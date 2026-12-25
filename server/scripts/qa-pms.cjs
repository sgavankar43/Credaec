#!/usr/bin/env node
/*
 * Isolated end-to-end API QA for the PMS architecture specification.
 * Spins up server/server.cjs in a throwaway PostgreSQL schema (PG_SCHEMA=qa_pms_test)
 * and exercises every phase: Auth, Bulk Onboarding, Client Registration, Manual Project Setup
 * + FX locking, Project Base Pay assignments, Last-Minute Change Requests & differential pay,
 * Unified Contributor & Payout Merge, Time Logs & Live Timers (BASELINE vs CHANGE_REQUEST),
 * Employee Isolation, and 6-Month Audit Formulas.
 *
 *   npm run qa:api
 */
const path = require('path');
const net = require('net');
const bcrypt = require('bcryptjs');
const { spawn } = require('child_process');

require('dotenv').config({ path: path.join(__dirname, '..', '..', '.env'), quiet: true });

const { Pool } = require('pg');
const fs = require('fs');

const ROOT = path.join(__dirname, '..', '..');
const SERVER_ENTRY = path.join(ROOT, 'server', 'server.cjs');
const SCHEMA_NAME = `qa_pms_${Date.now()}`;
const PASSWORD = 'QaPass@2026';

let BASE = '';
let serverProcess = null;
const serverLog = [];
const results = { pass: 0, fail: 0, failures: [] };

function section(title) {
    console.log(`\n${title}`);
}

function check(name, condition, detail) {
    if (condition) {
        results.pass += 1;
        console.log(`  PASS  ${name}`);
    } else {
        results.fail += 1;
        results.failures.push({ name, detail });
        console.log(`  FAIL  ${name}${detail === undefined ? '' : ` -> ${JSON.stringify(detail).slice(0, 320)}`}`);
    }
}

async function api(method, endpoint, { token, body } = {}) {
    const headers = {};
    if (token) headers.Authorization = `Bearer ${token}`;
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const res = await fetch(`${BASE}${endpoint}`, {
        method,
        headers,
        body: body !== undefined ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(15000),
    });
    const data = await res.json().catch(() => null);
    return { status: responseStatus(res), data };
}

function responseStatus(res) {
    return res.status;
}

function freePort() {
    return new Promise((resolve, reject) => {
        const probe = net.createServer();
        probe.unref();
        probe.on('error', reject);
        probe.listen(0, '127.0.0.1', () => {
            const { port } = probe.address();
            probe.close(() => resolve(port));
        });
    });
}

async function seedIsolatedSchema(pool) {
    const schemaSql = fs.readFileSync(path.join(ROOT, 'server', 'schema.sql'), 'utf-8');
    await pool.query(`CREATE SCHEMA "${SCHEMA_NAME}"`);
    await pool.query(`SET search_path TO "${SCHEMA_NAME}"`);
    await pool.query(schemaSql);

    const hash = bcrypt.hashSync(PASSWORD, 4);
    const seedUsers = [
        ['QAADM/01', 'QAADM/01', 'QA Admin', 'qa.admin@example.test', 'ADMIN', 'Management', 'Director', 'QA'],
        ['QAEMP/01', 'QAEMP/01', 'Core Employee One', 'qa.emp1@example.test', 'EMPLOYEE', 'Engineering', 'Structural Engineer', 'C1'],
        ['QAEMP/02', 'QAEMP/02', 'CR Specialist Two', 'qa.emp2@example.test', 'EMPLOYEE', 'CAD', 'CAD Specialist', 'C2'],
        ['QAEMP/03', 'QAEMP/03', 'Unassigned Three', 'qa.emp3@example.test', 'EMPLOYEE', 'Engineering', 'Engineer', 'U3'],
    ];
    for (const [id, code, name, email, role, dept, desig, init] of seedUsers) {
        await pool.query(
            `INSERT INTO users (id, employee_code, name, email, password_hash, role, department, designation, avatar_initials, status)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'ACTIVE')`,
            [id, code, name, email, hash, role, dept, desig, init]
        );
    }
}

function startServer(port) {
    serverProcess = spawn(process.execPath, [SERVER_ENTRY], {
        cwd: ROOT,
        env: {
            ...process.env,
            PORT: String(port),
            PG_SCHEMA: SCHEMA_NAME,
            TS_DISABLE_RATE_LIMIT: '1',
            SMTP_HOST: '',
            TZ: 'Asia/Kolkata',
        },
        stdio: ['ignore', 'pipe', 'pipe'],
    });
    const cap = d => { serverLog.push(d.toString()); };
    serverProcess.stdout.on('data', cap);
    serverProcess.stderr.on('data', cap);
}

async function waitForServer() {
    for (let i = 0; i < 120; i += 1) {
        if (serverProcess && serverProcess.exitCode !== null) {
            throw new Error(`Server exited early:\n${serverLog.join('')}`);
        }
        try {
            const res = await fetch(`${BASE}/health`, { signal: AbortSignal.timeout(1000) });
            if (res.ok) return;
        } catch {
            // waiting
        }
        await new Promise(r => setTimeout(r, 250));
    }
    throw new Error(`Server failed to become healthy:\n${serverLog.join('')}`);
}

function stopServer() {
    return new Promise(resolve => {
        if (!serverProcess || serverProcess.exitCode !== null) return resolve();
        const child = serverProcess;
        serverProcess = null;
        child.once('exit', () => resolve());
        child.kill('SIGTERM');
    });
}

async function main() {
    const pool = new Pool({ connectionString: process.env.DATABASE_URL });
    try {
        await seedIsolatedSchema(pool);
        const port = await freePort();
        BASE = `http://127.0.0.1:${port}/api`;
        startServer(port);
        await waitForServer();

        section('Auth & Role Enforcement');
        const adm = await api('POST', '/auth/login', { body: { email: 'qa.admin@example.test', password: PASSWORD } });
        check('admin login succeeds', adm.status === 200 && !!adm.data?.accessToken);
        const adminToken = adm.data.accessToken;

        const emp1 = await api('POST', '/auth/login', { body: { email: 'qa.emp1@example.test', password: PASSWORD } });
        check('employee 1 login succeeds', emp1.status === 200);
        const emp1Token = emp1.data.accessToken;

        const emp2 = await api('POST', '/auth/login', { body: { email: 'qa.emp2@example.test', password: PASSWORD } });
        const emp2Token = emp2.data.accessToken;
        const emp3 = await api('POST', '/auth/login', { body: { email: 'qa.emp3@example.test', password: PASSWORD } });
        const emp3Token = emp3.data.accessToken;

        check('employee blocked from /clients', (await api('GET', '/clients', { token: emp1Token })).status === 403);
        check('employee blocked from /audits/six-month', (await api('GET', '/audits/six-month', { token: emp1Token })).status === 403);

        section('Bulk Employee Onboarding');
        const bulk = await api('POST', '/users/bulk', {
            token: adminToken,
            body: {
                employees: [
                    { name: 'Bulk New User', email: 'bulk.new@example.test', role: 'EMPLOYEE', department: 'BIM', designation: 'BIM Modeler' },
                    { name: 'Duplicate', email: 'qa.emp1@example.test' },
                ],
            },
        });
        check('bulk upload creates valid row and skips duplicate', bulk.status === 201 && bulk.data.createdCount === 1 && bulk.data.skippedCount === 1, bulk.data);

        section('Phase 1: Client Setup & Manual Project Creation + FX Locking');
        const cRes = await api('POST', '/clients', {
            token: adminToken,
            body: { clientName: 'Acme International', companyName: 'Acme Intl LLC', country: 'United States', defaultCurrency: 'USD', email: 'pm@acme.test' },
        });
        check('admin creates international client', cRes.status === 201 && cRes.data.defaultCurrency === 'USD', cRes.data);
        const clientId = cRes.data.id;

        const badDateRange = await api('POST', '/projects', {
            token: adminToken,
            body: {
                clientId,
                projectCode: 'ACME-BAD-DATE',
                title: 'Inverted Dates',
                currencyCode: 'USD',
                manualProjectCost: 500,
                manualExchangeRate: 84,
                startDate: '2026-12-31',
                endDate: '2026-10-01',
            },
        });
        check('POST /projects rejects endDate < startDate with 400', badDateRange.status === 400, badDateRange.data);

        const pRes = await api('POST', '/projects', {
            token: adminToken,
            body: {
                clientId,
                projectCode: 'ACME-QA-01',
                title: 'Acme Structural Frame',
                currencyCode: 'USD',
                estimatedHours: 200,
                hourlyClientRate: 100,
                manualProjectCost: 18500, // manual quoted cost != 200*100
                manualExchangeRate: 84,
                status: 'ACTIVE',
                startDate: '2026-10-01',
                endDate: '2026-12-31',
            },
        });
        check('project locks baseRevenueLocked = manualProjectCost * manualExchangeRate (1554000)',
            pRes.status === 201 && pRes.data.baseRevenueLocked === 1554000, pRes.data);
        check('project preserves exact startDate/endDate without IST/UTC shift',
            pRes.data.startDate === '2026-10-01' && pRes.data.endDate === '2026-12-31', pRes.data);
        const projectId = pRes.data.id;

        const putBadDate = await api('PUT', `/projects/${projectId}`, {
            token: adminToken,
            body: { startDate: '2026-12-31', endDate: '2026-10-01' },
        });
        check('PUT /projects/:id rejects endDate < startDate with 400', putBadDate.status === 400, putBadDate.data);

        const lockedSetup = await api('PUT', `/projects/${projectId}`, {
            token: adminToken,
            body: { currencyCode: 'EUR', manualProjectCost: 100, manualExchangeRate: 1 },
        });
        check('project contract currency, quoted cost, and FX rate stay locked after setup', lockedSetup.status === 409, lockedSetup.data);
        const lockedProject = await api('GET', `/projects/${projectId}`, { token: adminToken });
        check('rejected contract edit leaves locked base revenue unchanged',
            lockedProject.status === 200 && lockedProject.data.baseRevenueLocked === 1554000,
            lockedProject.data);

        section('Phase 2: Core Team Allocation & Project Base Pay -> PayoutLedger');
        const paRes = await api('POST', `/projects/${projectId}/assignments`, {
            token: adminToken,
            body: { employeeId: 'QAEMP/01', assignedRole: 'LEAD_ENGINEER', allocatedHours: 100, fixedPayAmount: 150000 },
        });
        check('core assignment created with fixed Project Base Pay', paRes.status === 201 && paRes.data.fixedPayAmount === 150000, paRes.data);

        const ledger1 = await api('GET', `/audits/payout-ledger?projectId=${projectId}`, { token: adminToken });
        check('PROJECT_BASE_PAY inserted in immutable PayoutLedger',
            ledger1.status === 200 && ledger1.data.length === 1 && ledger1.data[0].payoutType === 'PROJECT_BASE_PAY' && ledger1.data[0].amountBase === 150000,
            ledger1.data);

        const paDup = await api('POST', `/projects/${projectId}/assignments`, {
            token: adminToken,
            body: { employeeId: 'QAEMP/01', assignedRole: 'DUPLICATE', allocatedHours: 10, fixedPayAmount: 500 },
        });
        check('duplicate core assignment returns 409', paDup.status === 409, paDup.data);

        const paApprove = await api('PATCH', `/projects/${projectId}/assignments/${paRes.data.id}`, {
            token: adminToken,
            body: { payoutStatus: 'APPROVED' },
        });
        const ledgerApproved = await api('GET', `/audits/payout-ledger?projectId=${projectId}`, { token: adminToken });
        check('payout status APPROVED sets approvedAt and leaves paidAt null',
            paApprove.status === 200 && paApprove.data.payoutStatus === 'APPROVED' &&
            !!ledgerApproved.data[0]?.approvedAt && ledgerApproved.data[0]?.paidAt === null,
            ledgerApproved.data[0]);

        const paRegress = await api('PATCH', `/projects/${projectId}/assignments/${paRes.data.id}`, {
            token: adminToken,
            body: { payoutStatus: 'PENDING' },
        });
        check('APPROVED -> PENDING status regression rejected with 409', paRegress.status === 409, paRegress.data);

        const paPatch = await api('PATCH', `/projects/${projectId}/assignments/${paRes.data.id}`, {
            token: adminToken,
            body: { payoutStatus: 'PAID' },
        });
        const ledgerPaid = await api('GET', `/audits/payout-ledger?projectId=${projectId}`, { token: adminToken });
        check('payout status transitions to PAID and preserves approvedAt',
            paPatch.status === 200 && paPatch.data.payoutStatus === 'PAID' &&
            ledgerPaid.data[0]?.approvedAt === ledgerApproved.data[0]?.approvedAt && !!ledgerPaid.data[0]?.paidAt,
            ledgerPaid.data[0]);

        const paPaidMut = await api('PATCH', `/projects/${projectId}/assignments/${paRes.data.id}`, {
            token: adminToken,
            body: { fixedPayAmount: 199999 },
        });
        check('PAID fixedPayAmount mutation rejected with 409', paPaidMut.status === 409, paPaidMut.data);

        section('Phase 3: Last-Minute Client Changes & Selective Staffing');
        const crBillable = await api('POST', `/projects/${projectId}/change-requests`, {
            token: adminToken,
            body: { title: 'Canopy Cantilever Change', isBillable: true, clientExtraFee: 2000 },
        });
        check('billable CR computes extraRevenueBase = 2000 * 84 = 168000',
            crBillable.status === 201 && crBillable.data.extraRevenueBase === 168000, crBillable.data);

        const crGoodwill = await api('POST', `/projects/${projectId}/change-requests`, {
            token: adminToken,
            body: { title: 'Goodwill Drawing Adjustment', isBillable: false, clientExtraFee: 500 },
        });
        check('unbilled CR forces extraRevenueBase = 0',
            crGoodwill.status === 201 && crGoodwill.data.extraRevenueBase === 0, crGoodwill.data);

        // Assign QAEMP/01 (CORE_AND_VARIABLE) with FLAT pay, and QAEMP/02 (VARIABLE_ONLY) with HOURLY pay
        const crAssign1 = await api('POST', `/change-requests/${crBillable.data.id}/assignments`, {
            token: adminToken,
            body: { employeeId: 'QAEMP/01', payModel: 'FLAT', hoursWorked: 10, rateOrFlatFee: 25000 },
        });
        check('CR FLAT assignment sets extraPayAmount = 25000', crAssign1.status === 201 && crAssign1.data.extraPayAmount === 25000);

        const crAssign2 = await api('POST', `/change-requests/${crBillable.data.id}/assignments`, {
            token: adminToken,
            body: { employeeId: 'QAEMP/02', payModel: 'HOURLY', hoursWorked: 15, rateOrFlatFee: 1000 },
        });
        check('CR HOURLY assignment computes extraPayAmount = 15 * 1000 = 15000', crAssign2.status === 201 && crAssign2.data.extraPayAmount === 15000);

        const crDup = await api('POST', `/change-requests/${crBillable.data.id}/assignments`, {
            token: adminToken,
            body: { employeeId: 'QAEMP/01', payModel: 'FLAT', rateOrFlatFee: 1000 },
        });
        check('duplicate CR assignment returns 409', crDup.status === 409, crDup.data);

        const crList = await api('GET', `/projects/${projectId}/change-requests`, { token: adminToken });
        const crBillRow = crList.data?.find(c => c.id === crBillable.data.id);
        const crGoodRow = crList.data?.find(c => c.id === crGoodwill.data.id);
        check('GET /projects/:id/change-requests returns assigneeCount and totalVariablePayout',
            crList.status === 200 &&
            crBillRow?.assigneeCount === 2 && crBillRow?.totalVariablePayout === 40000 && crBillRow?.assignments?.length === 2 &&
            crGoodRow?.assigneeCount === 0 && crGoodRow?.totalVariablePayout === 0 && crGoodRow?.clientExtraFee === 0,
            crList.data);

        const crLedger = await api('GET', `/audits/payout-ledger?projectId=${projectId}`, { token: adminToken });
        const crLedgerRows = crLedger.data.filter(l => l.payoutType === 'LAST_MINUTE_CHANGE_PAY');
        check('LAST_MINUTE_CHANGE_PAY ledger entries reference project and change request',
            crLedgerRows.length === 2 &&
            crLedgerRows.every(l => l.projectId === projectId && l.changeRequestId === crBillable.data.id && l.status === 'PENDING') &&
            crLedgerRows.reduce((s, l) => s + l.amountBase, 0) === 40000,
            crLedgerRows);

        section('Phase 4: Unified Contributor Payouts, Isolation, Time Logs & Live Timer');
        for (const d of ['2026-11-10', '2026-11-11', '2026-11-12', '2026-11-13']) {
            const tl = await api('POST', '/time-logs', {
                token: emp1Token,
                body: { projectId, workType: 'BASELINE', hoursLogged: 20, loggedDate: d, notes: 'Baseline frame' },
            });
            if (tl.status !== 201) throw new Error(`Failed baseline log: ${JSON.stringify(tl)}`);
        }
        await api('POST', '/time-logs', {
            token: emp1Token,
            body: { projectId, workType: 'CHANGE_REQUEST', changeRequestId: crBillable.data.id, hoursLogged: 10, loggedDate: '2026-12-02', notes: 'CR canopy calc' },
        });
        await api('POST', '/time-logs', {
            token: emp2Token,
            body: { projectId, workType: 'CHANGE_REQUEST', changeRequestId: crBillable.data.id, hoursLogged: 15, loggedDate: '2026-12-03', notes: 'CR CAD drawings' },
        });

        // Unassigned employee 3 must be blocked from project & logging time
        check('unassigned employee cannot access project workspace', (await api('GET', `/projects/${projectId}`, { token: emp3Token })).status === 404);
        check('unassigned employee blocked from logging time',
            (await api('POST', '/time-logs', { token: emp3Token, body: { projectId, workType: 'BASELINE', hoursLogged: 5 } })).status === 403);

        // Time log validation guards
        check('invalid workType rejected with 400',
            (await api('POST', '/time-logs', { token: emp1Token, body: { projectId, workType: 'OTHER', hoursLogged: 1, loggedDate: '2026-11-15' } })).status === 400);
        check('CHANGE_REQUEST without changeRequestId rejected with 400',
            (await api('POST', '/time-logs', { token: emp1Token, body: { projectId, workType: 'CHANGE_REQUEST', hoursLogged: 1, loggedDate: '2026-11-15' } })).status === 400);
        check('BASELINE with changeRequestId rejected with 400',
            (await api('POST', '/time-logs', { token: emp1Token, body: { projectId, workType: 'BASELINE', changeRequestId: crBillable.data.id, hoursLogged: 1, loggedDate: '2026-11-15' } })).status === 400);
        check('invalid loggedDate rejected with 400',
            (await api('POST', '/time-logs', { token: emp1Token, body: { projectId, workType: 'BASELINE', hoursLogged: 1, loggedDate: '2026-02-30' } })).status === 400);
        check('unknown projectId rejected with 404 for admin time log',
            (await api('POST', '/time-logs', { token: adminToken, body: { projectId: 'missing-proj', employeeId: 'QAEMP/01', workType: 'BASELINE', hoursLogged: 1 } })).status === 404);
        check('non-existent changeRequestId rejected with 400',
            (await api('POST', '/time-logs', { token: emp1Token, body: { projectId, workType: 'CHANGE_REQUEST', changeRequestId: 'missing-cr', hoursLogged: 1, loggedDate: '2026-11-15' } })).status === 400);

        // Live timer start/pause/resume reflected on admin board -> stop creates TimeLog
        const tStart = await api('POST', '/timers/start', { token: emp1Token, body: { projectId, workType: 'BASELINE', notes: 'Live session' } });
        check('employee can start BASELINE live timer', tStart.status === 200 && tStart.data?.status === 'RUNNING', tStart);
        await api('POST', '/timers/pause', { token: emp1Token, body: {} });
        await api('POST', '/timers/resume', { token: emp1Token, body: {} });
        const adminTimers = await api('GET', '/timers/active', { token: adminToken });
        check('admin sees employee live BASELINE timer', adminTimers.status === 200 && adminTimers.data.some(t => t.userId === 'QAEMP/01' && t.workType === 'BASELINE'), adminTimers);
        await new Promise(r => setTimeout(r, 1100));
        const stopped = await api('POST', '/timers/stop', { token: emp1Token, body: {} });
        check('stopping live timer persists BASELINE time_log', stopped.status === 200 && stopped.data?.source === 'TIMER' && stopped.data?.workType === 'BASELINE', stopped);

        const merged = await api('GET', `/projects/${projectId}/team-payouts`, { token: adminToken });
        const c1 = merged.data.contributors.find(c => c.employeeId === 'QAEMP/01');
        const c2 = merged.data.contributors.find(c => c.employeeId === 'QAEMP/02');
        check('CORE_AND_VARIABLE merged accurately for QAEMP/01',
            c1 && c1.involvement === 'CORE_AND_VARIABLE' && c1.projectBasePay === 150000 && c1.lastMinuteChangePay === 25000 && c1.totalPaid === 175000 &&
            c1.changeRequestHours === 10 && Array.isArray(c1.changeBreakdown) && c1.changeBreakdown.length === 1,
            c1);
        check('VARIABLE_ONLY merged accurately for QAEMP/02 with designation',
            c2 && c2.involvement === 'VARIABLE_ONLY' && c2.projectBasePay === 0 && c2.lastMinuteChangePay === 15000 && c2.totalPaid === 15000 &&
            c2.baseHours === 0 && c2.changeRequestHours === 15 && c2.designation === 'CAD Specialist' && c2.changeBreakdown?.length === 1,
            c2);
        check('Project FinancialSummary computes totalRevenue=1722000, totalPayout=190000, netProfit=1532000',
            merged.data.financialSummary.currencyCode === 'USD' &&
            merged.data.financialSummary.manualExchangeRate === 84 &&
            merged.data.financialSummary.totalProjectRevenue === 1722000 &&
            merged.data.financialSummary.totalTeamPayout === 190000 &&
            merged.data.financialSummary.netProfit === 1532000 &&
            merged.data.financialSummary.marginPercent === 88.97,
            merged.data.financialSummary);

        // Client projects summary endpoint
        const clientProjects = await api('GET', `/clients/${clientId}/projects`, { token: adminToken });
        check('GET /clients/:id/projects aggregates revenue, payout, profit',
            clientProjects.status === 200 && clientProjects.data.summary.totalRevenueBase === 1722000 && clientProjects.data.summary.netProfit === 1532000,
            clientProjects.data.summary);

        section('Phase 5: 6-Month Audit & Profitability Engine');
        check('invalid audit startDate format rejected with 400',
            (await api('GET', '/audits/six-month?startDate=invalid&endDate=2026-12-31', { token: adminToken })).status === 400);
        check('invalid audit calendar date rejected with 400',
            (await api('GET', '/audits/six-month?startDate=2026-02-30&endDate=2026-12-31', { token: adminToken })).status === 400);
        check('inverted audit date bounds rejected with 400',
            (await api('GET', '/audits/six-month?startDate=2026-12-31&endDate=2026-07-01', { token: adminToken })).status === 400);

        const emptyAudit = await api('GET', '/audits/six-month?startDate=2025-01-01&endDate=2025-06-30', { token: adminToken });
        check('empty audit window guards division by zero cleanly',
            emptyAudit.status === 200 && emptyAudit.data.clientReport.length === 0 &&
            emptyAudit.data.employeeReport.length === 0 && emptyAudit.data.summary.overallMarginPercent === 0,
            emptyAudit.data);

        // Zero-revenue client/project with unbilled CR and zero hours (division-by-zero guards)
        const zeroClient = await api('POST', '/clients', {
            token: adminToken,
            body: { clientName: 'Zero Revenue Client', country: 'India', defaultCurrency: 'INR' },
        });
        const zeroProj = await api('POST', '/projects', {
            token: adminToken,
            body: {
                clientId: zeroClient.data.id,
                projectCode: 'ZERO-QA-01',
                title: 'Zero Revenue Goodwill Pilot',
                currencyCode: 'INR',
                manualProjectCost: 0,
                manualExchangeRate: 1,
                startDate: '2026-10-15',
            },
        });
        const zeroCr = await api('POST', `/projects/${zeroProj.data.id}/change-requests`, {
            token: adminToken,
            body: { title: 'Unbilled Goodwill CR', isBillable: false, clientExtraFee: 999 },
        });
        await api('POST', `/change-requests/${zeroCr.data.id}/assignments`, {
            token: adminToken,
            body: { employeeId: 'QAEMP/03', payModel: 'FLAT', rateOrFlatFee: 0 },
        });

        // IST/UTC boundary check: project starting exactly on H2 start date (2026-07-01)
        const boundaryClient = await api('POST', '/clients', {
            token: adminToken,
            body: { clientName: 'Boundary Date Client', country: 'India', defaultCurrency: 'INR' },
        });
        const boundaryProj = await api('POST', '/projects', {
            token: adminToken,
            body: {
                clientId: boundaryClient.data.id,
                projectCode: 'BND-26-0701',
                title: 'H2 Boundary Project',
                currencyCode: 'INR',
                manualProjectCost: 50000,
                manualExchangeRate: 1,
                startDate: '2026-07-01',
                endDate: '2026-07-31',
            },
        });
        check('TZ=Asia/Kolkata project on 2026-07-01 returns exact YYYY-MM-DD dates',
            boundaryProj.status === 201 && boundaryProj.data.startDate === '2026-07-01' && boundaryProj.data.endDate === '2026-07-31',
            boundaryProj.data);

        const audit = await api('GET', '/audits/six-month?startDate=2026-07-01&endDate=2026-12-31', { token: adminToken });
        const acmeAudit = audit.data.clientReport.find(c => c.clientId === clientId);
        const zeroAudit = audit.data.clientReport.find(c => c.clientId === zeroClient.data.id);
        const boundaryAudit = audit.data.clientReport.find(c => c.clientId === boundaryClient.data.id);
        const emp1Audit = audit.data.employeeReport.find(e => e.employeeId === 'QAEMP/01');
        const emp2Audit = audit.data.employeeReport.find(e => e.employeeId === 'QAEMP/02');
        const emp3Audit = audit.data.employeeReport.find(e => e.employeeId === 'QAEMP/03');

        const expectedEmp1BaseHrs = Number((80 + (stopped.data?.hoursLogged || 0)).toFixed(2));
        const expectedEmp1TotalHrs = Number((expectedEmp1BaseHrs + 10).toFixed(2));
        const expectedEmp1EffRate = Number((175000 / expectedEmp1TotalHrs).toFixed(2));
        const expectedEmp1AccRatio = Number((100 / expectedEmp1BaseHrs).toFixed(2));

        check('H2 audit includes base_revenue_locked for project starting on 2026-07-01 in Asia/Kolkata',
            boundaryAudit && boundaryAudit.totalRevenueBase === 50000 && boundaryAudit.netProfit === 50000,
            boundaryAudit);
        check('6-month client audit calculates unbilled CR ratio = 50% and exact profit margin parity',
            acmeAudit && acmeAudit.totalChangeRequests === 2 && acmeAudit.unbilledChangeRequests === 1 &&
            acmeAudit.unbilledChangeRatioPercent === 50 && acmeAudit.totalCost === 190000 &&
            acmeAudit.netProfit === 1532000 && acmeAudit.profitMarginPercent === 88.97,
            acmeAudit);
        check('zero-revenue unbilled CR client guards profitMarginPercent=0 and unbilledChangeRatioPercent=100',
            zeroAudit && zeroAudit.totalRevenueBase === 0 && zeroAudit.profitMarginPercent === 0 &&
            zeroAudit.totalChangeRequests === 1 && zeroAudit.unbilledChangeRequests === 1 &&
            zeroAudit.unbilledChangeRatioPercent === 100 && zeroCr.data.extraRevenueBase === 0,
            zeroAudit);
        check('clientReport sorted by netProfit descending',
            audit.data.clientReport.length === 3 &&
            audit.data.clientReport[0].netProfit >= audit.data.clientReport[1].netProfit &&
            audit.data.clientReport[1].netProfit >= audit.data.clientReport[2].netProfit,
            audit.data.clientReport);
        check('6-month employee audit computes accuracy ratio & effective hourly cost with exact rounding parity',
            emp1Audit && emp1Audit.basePayEarned === 150000 && emp1Audit.changeRequestPayEarned === 25000 &&
            emp1Audit.totalEarned === 175000 && emp1Audit.actualBaseHours === expectedEmp1BaseHrs &&
            emp1Audit.changeRequestHours === 10 && emp1Audit.totalHours === expectedEmp1TotalHrs &&
            emp1Audit.effectiveHourlyCost === expectedEmp1EffRate && emp1Audit.estimationAccuracyRatio === expectedEmp1AccRatio &&
            emp1Audit.changeRequestsHandled === 1,
            emp1Audit);
        check('VARIABLE_ONLY specialist returns estimationAccuracyRatio=null and exact hourly cost',
            emp2Audit && emp2Audit.totalEarned === 15000 && emp2Audit.actualBaseHours === 0 &&
            emp2Audit.changeRequestHours === 15 && emp2Audit.totalHours === 15 &&
            emp2Audit.effectiveHourlyCost === 1000 && emp2Audit.estimationAccuracyRatio === null,
            emp2Audit);
        check('zero-hours employee guards effectiveHourlyCost=0 and estimationAccuracyRatio=null',
            emp3Audit && emp3Audit.totalHours === 0 && emp3Audit.effectiveHourlyCost === 0 &&
            emp3Audit.estimationAccuracyRatio === null && emp3Audit.changeRequestsHandled === 1,
            emp3Audit);
        check('employeeReport sorted by totalEarned descending',
            audit.data.employeeReport.length === 3 &&
            audit.data.employeeReport[0].totalEarned >= audit.data.employeeReport[1].totalEarned &&
            audit.data.employeeReport[1].totalEarned >= audit.data.employeeReport[2].totalEarned,
            audit.data.employeeReport);

        const partialAudit = await api('GET', '/audits/six-month?startDate=2026-07-01&endDate=2026-11-30', { token: adminToken });
        const partialClient = partialAudit.data.clientReport.find(c => c.clientId === clientId);
        const partialEmployee = partialAudit.data.employeeReport.find(e => e.employeeId === 'QAEMP/01');
        check('audit excludes December change requests and payouts from a November cutoff',
            partialClient && partialClient.totalRevenueBase === 1554000 && partialClient.totalChangeRequests === 0 &&
            partialClient.totalBasePayouts === 0 && partialClient.totalChangePayouts === 0,
            partialClient);
        check('audit still includes in-window time logs for an employee assigned before the period',
            partialEmployee && partialEmployee.actualBaseHours === 80 && partialEmployee.changeRequestHours === 0,
            partialEmployee);

        await stopServer();
    } catch (err) {
        results.fail += 1;
        console.error('\n  FAIL  QA suite error ->', err);
        if (serverLog.length) {
            console.error('\n--- server log ---\n' + serverLog.join(''));
        }
    } finally {
        await stopServer();
        await pool.query(`DROP SCHEMA IF EXISTS "${SCHEMA_NAME}" CASCADE`).catch(() => {});
        await pool.end();
        console.log(`\n${'='.repeat(60)}`);
        if (results.fail > 0 && serverLog.length) {
            console.log('--- server log tail ---\n' + serverLog.join('').slice(-2000));
        }
        console.log(`  PMS QA RESULT: ${results.pass} passed, ${results.fail} failed`);
        console.log(`${'='.repeat(60)}\n`);
        process.exit(results.fail === 0 ? 0 : 1);
    }
}

main().catch(err => {
    console.error('QA crashed:', err);
    process.exit(1);
});
