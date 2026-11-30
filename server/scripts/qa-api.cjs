/*
 * Isolated end-to-end API QA.
 * Spins up the real server against a throwaway database (TS_DB_FILE) on a free
 * port, then exercises auth, role enforcement, ownership, persistence,
 * approvals, payroll, billing, timers, audit and settings.
 *
 *   node server/scripts/qa-api.cjs
 *
 * Production server/data/db.json is never touched.
 */
const path = require('path');
const fs = require('fs');
const net = require('net');
const bcrypt = require('bcryptjs');
const { spawn } = require('child_process');

const ROOT = path.join(__dirname, '..', '..');
const SERVER_ENTRY = path.join(ROOT, 'server', 'server.cjs');
const DB_FILE = path.join(ROOT, 'server', 'data', 'qa-db.json');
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
        console.log(`  FAIL  ${name}${detail === undefined ? '' : ` -> ${JSON.stringify(detail).slice(0, 400)}`}`);
    }
}

async function api(method, endpoint, options = {}) {
    const headers = {};
    if (options.token) headers.Authorization = `Bearer ${options.token}`;
    if (options.body !== undefined) headers['Content-Type'] = 'application/json';

    const response = await fetch(`${BASE}${endpoint}`, {
        method,
        headers,
        body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
        signal: AbortSignal.timeout(15000),
    });

    let data = null;
    try {
        data = await response.json();
    } catch {
        data = null;
    }
    return { status: response.status, data };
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

function writeSeedDb() {
    fs.mkdirSync(path.dirname(DB_FILE), { recursive: true });
    if (fs.existsSync(DB_FILE)) fs.unlinkSync(DB_FILE);

    const hash = bcrypt.hashSync(PASSWORD, 4);
    const now = new Date().toISOString();
    const base = {
        password_hash: hash,
        status: 'ACTIVE',
        email_prefs_task_assign: 1,
        email_prefs_task_update: 1,
        email_prefs_approval: 1,
        created_at: now,
        updated_at: now,
    };

    const seed = {
        users: [
            { ...base, id: 'QAADM/01-26', name: 'QA Admin', email: 'qa.admin@example.test', role: 'ADMIN', department: 'QA', designation: 'QA Lead', avatar_initials: 'QA', hourly_cost_rate: 0 },
            { ...base, id: 'QAEMP/01-26', name: 'QA Employee One', email: 'qa.emp1@example.test', role: 'EMPLOYEE', department: 'Engineering', designation: 'Engineer', avatar_initials: 'E1', hourly_cost_rate: 500 },
            { ...base, id: 'QAEMP/02-26', name: 'QA Employee Two', email: 'qa.emp2@example.test', role: 'EMPLOYEE', department: 'Engineering', designation: 'Engineer', avatar_initials: 'E2', hourly_cost_rate: 400 },
            { ...base, id: 'QAEMP/03-26', name: 'QA Employee Three', email: 'qa.emp3@example.test', role: 'EMPLOYEE', department: 'Engineering', designation: 'Engineer', avatar_initials: 'E3', hourly_cost_rate: 0 },
        ],
        taskCategories: [{ id: 'cat_qa', name: 'QA Category' }],
        notifications: [],
        passwordResetTokens: [],
        refreshTokens: [],
        activeTimers: [],
        entries: [],
        projects: [],
        clients: [],
        invoices: [],
        approvals: [],
        availability: [],
        payrollRuns: [],
        payrollRecords: [],
        employeeRates: [],
        auditLogs: [],
        settings: {},
    };

    fs.writeFileSync(DB_FILE, JSON.stringify(seed, null, 2));
}

function startServer() {
    serverProcess = spawn(process.execPath, [SERVER_ENTRY], {
        cwd: ROOT,
        env: {
            ...process.env,
            PORT: process.env.QA_PORT || '',
            TS_DB_FILE: DB_FILE,
            TS_DISABLE_RATE_LIMIT: '1',
            SMTP_HOST: '',
            SMTP_USER: '',
            SMTP_PASS: '',
        },
        stdio: ['ignore', 'pipe', 'pipe'],
    });

    const capture = chunk => {
        const text = chunk.toString();
        serverLog.push(text);
        if (serverLog.join('').length > 20000) serverLog.shift();
    };
    serverProcess.stdout.on('data', capture);
    serverProcess.stderr.on('data', capture);

    return serverProcess;
}

async function waitForServer() {
    for (let attempt = 0; attempt < 80; attempt += 1) {
        if (serverProcess && serverProcess.exitCode !== null) {
            throw new Error(`Server exited early with code ${serverProcess.exitCode}\n${serverLog.join('')}`);
        }
        try {
            const response = await fetch(`${BASE}/health`, { signal: AbortSignal.timeout(1500) });
            if (response.ok) return;
        } catch {
            // not listening yet
        }
        await new Promise(resolve => setTimeout(resolve, 250));
    }
    throw new Error(`Server did not become ready\n${serverLog.join('')}`);
}

function stopServer() {
    return new Promise(resolve => {
        const child = serverProcess;
        serverProcess = null;
        if (!child || child.exitCode !== null) return resolve();
        const timer = setTimeout(() => {
            try { child.kill('SIGKILL'); } catch { /* already gone */ }
            resolve();
        }, 5000);
        child.once('exit', () => {
            clearTimeout(timer);
            resolve();
        });
        child.kill();
    });
}

function addDays(dateStr, days) {
    const date = new Date(`${dateStr}T00:00:00Z`);
    date.setUTCDate(date.getUTCDate() + days);
    return date.toISOString().slice(0, 10);
}

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

function mondayOf(date) {
    const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
    d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
    return d.toISOString().slice(0, 10);
}

function monthLabel(dateStr) {
    const d = new Date(`${dateStr}T00:00:00Z`);
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    return `${months[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

async function loginAs(email) {
    const result = await api('POST', '/auth/login', { body: { email, password: PASSWORD } });
    return result;
}

async function main() {
    const port = await freePort();
    BASE = `http://127.0.0.1:${port}/api`;
    writeSeedDb();
    process.env.QA_PORT = String(port);
    startServer();
    await waitForServer();

    const ids = {
        admin: 'QAADM/01-26',
        emp1: 'QAEMP/01-26',
        emp2: 'QAEMP/02-26',
        emp3: 'QAEMP/03-26',
    };
    const weekStart = mondayOf(new Date());
    const weekDay2 = addDays(weekStart, 1);
    const period = monthLabel(weekStart);
    // Payroll is computed per calendar month, so an entry placed on weekDay2 leaks
    // into next month whenever the current week straddles a month boundary.
    const payrollDay = monthLabel(weekDay2) === period ? weekDay2 : weekStart;

    // ---------------------------------------------------------------- auth
    section('Auth & session');
    let res = await api('GET', '/health');
    check('health endpoint responds', res.status === 200 && res.data?.status === 'ok', res);

    for (const endpoint of ['/entries', '/clients', '/approvals', '/audit-logs', '/payroll/rates']) {
        res = await api('GET', endpoint);
        check(`unauthenticated GET ${endpoint} is rejected`, res.status === 401, res.status);
    }

    res = await loginAs('qa.admin@example.test');
    check('admin login succeeds', res.status === 200 && !!res.data?.accessToken, res.status);
    const adminToken = res.data?.accessToken;
    check('login payload exposes role, not password hash', res.data?.user?.role === 'ADMIN' && !('password_hash' in (res.data?.user || {})), res.data?.user);

    res = await loginAs('qa.emp1@example.test');
    check('employee login succeeds', res.status === 200 && !!res.data?.accessToken, res.status);
    const emp1Token = res.data?.accessToken;

    res = await loginAs('qa.emp2@example.test');
    const emp2Token = res.data?.accessToken;
    check('second employee login succeeds', res.status === 200 && !!emp2Token, res.status);

    res = await api('POST', '/auth/login', { body: { email: 'qa.emp1@example.test', password: 'wrong-password' } });
    check('wrong password is rejected', res.status === 401, res.status);

    res = await api('GET', '/auth/me', { token: emp1Token });
    check('/auth/me returns the signed-in user', res.status === 200 && res.data?.id === ids.emp1, res.data);

    res = await api('PUT', '/auth/preferences', { token: emp1Token, body: { taskAssign: false, taskUpdate: false, approval: false } });
    check('employees can update their own notification preferences', res.status === 200 && res.data?.emailPrefs?.approval === false, res.data);
    res = await api('PUT', '/auth/preferences', { token: emp1Token, body: { approval: 'yes' } });
    check('notification preferences reject non-boolean values', res.status === 400, res.status);
    res = await api('GET', '/auth/me', { token: emp1Token });
    check('notification preferences persist on the profile', res.data?.emailPrefs?.taskAssign === false && res.data?.emailPrefs?.approval === false, res.data?.emailPrefs);

    const refreshToken = (await loginAs('qa.emp2@example.test')).data?.refreshToken;
    res = await api('POST', '/auth/refresh-token', { body: { refreshToken } });
    check('refresh token issues a new access token', res.status === 200 && !!res.data?.accessToken, res.status);
    const rotatedRefreshToken = res.data?.refreshToken;
    check('refresh token rotates on use', !!rotatedRefreshToken && rotatedRefreshToken !== refreshToken, res.data?.refreshToken);

    res = await api('POST', '/auth/refresh-token', { body: { refreshToken } });
    check('a spent refresh token cannot be replayed', res.status === 401, res.status);

    res = await api('POST', '/auth/refresh-token', { body: { refreshToken: rotatedRefreshToken } });
    check('the rotated refresh token is accepted', res.status === 200 && !!res.data?.accessToken, res.status);

    // ------------------------------------------------------ password reset
    section('Password reset');
    res = await api('POST', '/auth/forgot-password', { body: { email: 'nobody@example.test' } });
    check('forgot-password does not reveal unknown emails', res.status === 200 && /if the email exists/i.test(res.data?.message || ''), res);

    res = await api('POST', '/auth/forgot-password', { body: { email: 'qa.emp3@example.test' } });
    check('forgot-password accepts a known account', res.status === 200, res.status);

    const resetDb = JSON.parse(fs.readFileSync(DB_FILE, 'utf-8'));
    const resetToken = [...(resetDb.passwordResetTokens || [])].reverse().find(t => t.user_id === ids.emp3 && !t.used);
    check('a one-time reset token is issued', !!resetToken && new Date(resetToken.expires_at).getTime() > Date.now(), resetToken && { expires_at: resetToken.expires_at });

    res = await api('POST', '/auth/reset-password', { body: { token: resetToken.token, newPassword: 'short' } });
    check('reset rejects passwords under 8 characters', res.status === 400, res.status);

    res = await api('POST', '/auth/reset-password', { body: { token: 'not-a-real-token', newPassword: 'QaNewPass@2026' } });
    check('reset rejects an invalid token', res.status === 400, res.status);

    res = await api('POST', '/auth/reset-password', { body: { token: resetToken.token, newPassword: 'QaNewPass@2026' } });
    check('reset accepts a valid token', res.status === 200, res);

    res = await api('POST', '/auth/login', { body: { email: 'qa.emp3@example.test', password: PASSWORD } });
    check('old password stops working after reset', res.status === 401, res.status);

    res = await api('POST', '/auth/login', { body: { email: 'qa.emp3@example.test', password: 'QaNewPass@2026' } });
    check('new password can sign in after reset', res.status === 200 && !!res.data?.accessToken, res.status);

    res = await api('POST', '/auth/reset-password', { body: { token: resetToken.token, newPassword: 'AnotherPass@2026' } });
    check('reset tokens are single-use', res.status === 400, res.status);

    // ------------------------------------------------------- role isolation
    section('Role isolation');
    res = await api('GET', '/users', { token: emp1Token });
    check('employee cannot list user admin records', res.status === 403, res.status);

    res = await api('GET', '/users/directory', { token: emp1Token });
    const directory = Array.isArray(res.data) ? res.data : [];
    check('employee can read the user directory', res.status === 200 && directory.length >= 4, res.status);
    check('directory does not leak cost rates', directory.every(u => !('hourlyCostRate' in u) && !('password_hash' in u)));

    for (const endpoint of ['/clients', '/invoices', '/payroll/runs', '/payroll/rates', '/approvals', '/audit-logs']) {
        res = await api('GET', endpoint, { token: emp1Token });
        check(`employee cannot read ${endpoint}`, res.status === 403, res.status);
    }

    res = await api('PUT', '/settings', { token: emp1Token, body: { general: { companyName: 'Hijack' } } });
    check('employee cannot write settings', res.status === 403, res.status);

    res = await api('GET', '/settings', { token: emp1Token });
    check('employee can read settings', res.status === 200, res.status);

    res = await api('GET', '/categories', { token: emp1Token });
    check('employee can read task categories', res.status === 200 && res.data?.length === 1, res.status);

    res = await api('POST', '/categories', { token: emp1Token, body: { name: 'Rogue' } });
    check('employee cannot create task categories', res.status === 403, res.status);

    // -------------------------------------------------------- admin guards
    section('Admin account guards');
    res = await api('PUT', `/users/${encodeURIComponent(ids.admin)}`, { token: adminToken, body: { role: 'EMPLOYEE' } });
    check('last active admin cannot demote themselves', res.status === 400, res);

    res = await api('DELETE', `/users/${encodeURIComponent(ids.admin)}`, { token: adminToken });
    check('admin cannot delete their own account', res.status === 400, res);

    res = await api('POST', '/users', {
        token: adminToken,
        body: { name: 'QA Temp User', email: 'qa.temp@example.test', role: 'EMPLOYEE', password: PASSWORD, hourlyCostRate: 450 },
    });
    check('admin can create an employee', res.status === 201 && res.data?.hourlyCostRate === 450, res);
    const tempUserId = res.data?.id;
    check('new user response has no password hash', !('password_hash' in (res.data || {})));

    res = await api('POST', '/users', {
        token: adminToken,
        body: { name: 'Duplicate', email: 'qa.temp@example.test', role: 'EMPLOYEE', password: PASSWORD },
    });
    check('duplicate email is rejected', res.status === 409, res.status);

    res = await api('PUT', `/users/${encodeURIComponent(tempUserId)}`, { token: adminToken, body: { email: 'not-an-email' } });
    check('invalid email is rejected on update', res.status === 400, res.status);

    res = await api('PUT', `/users/${encodeURIComponent(tempUserId)}`, { token: adminToken, body: { email: 'qa.emp1@example.test' } });
    check('duplicate email is rejected on update', res.status === 409, res.status);

    res = await api('PUT', `/users/${encodeURIComponent(ids.emp2)}`, { token: adminToken, body: { email: '  QA.Emp2@Example.TEST ' } });
    check('email updates are trimmed and normalized', res.status === 200 && res.data?.email === 'qa.emp2@example.test', res.data);

    res = await api('PUT', `/users/${encodeURIComponent(tempUserId)}`, { token: adminToken, body: { hourlyCostRate: -5 } });
    check('negative hourly rate is rejected', res.status === 400, res.status);

    res = await api('DELETE', `/users/${encodeURIComponent(tempUserId)}`, { token: adminToken });
    check('admin can delete an employee', res.status === 200, res);

    // -------------------------------------------------- master data / leak
    section('Master data & data exposure');
    res = await api('POST', '/clients', { token: adminToken, body: { name: 'QA Client', companyName: 'QA Client Pvt Ltd' } });
    check('admin can create a client', res.status === 201 && !!res.data?.id, res);
    const clientId = res.data?.id;

    res = await api('POST', '/clients', { token: adminToken, body: {} });
    check('client without a name is rejected', res.status === 400, res.status);

    const projectBody = {
        name: 'QA Project',
        clientId,
        status: 'ACTIVE',
        budgetAmount: 100000,
        globalRate: 1200,
        monthlyHourCap: 160,
        teamMembers: [{ userId: ids.emp1, role: 'ENGINEER', accessLevel: 'EDIT', billableRate: 1000 }],
        milestones: [{ id: 'm1', name: 'Concept', estimatedHours: 40, deadline: '2026-12-01', status: 'IN_PROGRESS', budget: 5000 }],
    };
    res = await api('POST', '/projects', { token: adminToken, body: projectBody });
    check('admin can create a project', res.status === 201 && !!res.data?.id, res);
    const projectId = res.data?.id;

    res = await api('POST', '/projects', { token: adminToken, body: { name: 'No client', clientId: 'missing-client' } });
    check('project with unknown client is rejected', res.status === 400, res.status);

    res = await api('POST', '/projects', { token: emp1Token, body: { name: 'Rogue project', clientId } });
    check('employee cannot create projects', res.status === 403, res.status);

    res = await api('GET', `/projects/${projectId}`, { token: emp1Token });
    const project = res.data || {};
    check('employee can read the project', res.status === 200 && project.name === 'QA Project', res.status);
    check('employee project view hides budget, rates and cap',
        project.budgetAmount === undefined && project.globalRate === undefined && project.monthlyHourCap === undefined,
        { budgetAmount: project.budgetAmount, globalRate: project.globalRate, monthlyHourCap: project.monthlyHourCap });
    check('employee project view hides team billing rates', project.teamMembers?.[0]?.billableRate === undefined, project.teamMembers);
    check('employee project view hides milestone budgets', project.milestones?.[0]?.budget === undefined, project.milestones);

    res = await api('GET', `/projects/${projectId}`, { token: adminToken });
    check('admin project view keeps internal financials', res.data?.budgetAmount === 100000 && res.data?.globalRate === 1200, res.data);

    // ------------------------------------------------- assignment emails
    section('Assignment email notifications');
    check('project records the admin who created it', res.data?.createdBy === ids.admin, res.data?.createdBy);

    res = await api('GET', '/notifications', { token: emp1Token });
    const emp1Assignments = (res.data || []).filter(n => n.type === 'TASK_ASSIGNMENT' && n.title === 'QA Project');
    check('assigned employee gets an in-app assignment notification', emp1Assignments.length === 1, emp1Assignments.length);
    check('assignment email honours the opt-out preference', emp1Assignments[0]?.emailSent === false, emp1Assignments[0]?.emailSent);

    res = await api('PUT', `/projects/${projectId}`, {
        token: adminToken,
        body: { teamMembers: [...projectBody.teamMembers, { userId: ids.emp2, role: 'DRAFTER', accessLevel: 'EDIT' }] },
    });
    check('admin can add a team member to an existing project', res.status === 200 && res.data?.teamMembers?.length === 2, res.status);

    await sleep(100);
    res = await api('GET', '/notifications', { token: emp2Token });
    const emp2Assignments = (res.data || []).filter(n => n.type === 'TASK_ASSIGNMENT' && n.title === 'QA Project');
    check('newly added member gets an assignment notification', emp2Assignments.length === 1, emp2Assignments.length);
    check('assignment email is dispatched and recorded', emp2Assignments[0]?.emailSent === true, emp2Assignments[0]?.emailSent);

    res = await api('GET', '/notifications', { token: emp1Token });
    check('existing members are not re-notified when the team is edited',
        (res.data || []).filter(n => n.type === 'TASK_ASSIGNMENT' && n.title === 'QA Project').length === 1,
        (res.data || []).filter(n => n.type === 'TASK_ASSIGNMENT' && n.title === 'QA Project').length);

    res = await api('POST', '/availability', { token: adminToken, body: { title: 'QA Leave', type: 'LEAVE', startDate: addDays(weekStart, 20), endDate: addDays(weekStart, 21) } });
    check('admin can create availability events', res.status === 201, res.status);
    const availabilityId = res.data?.id;

    res = await api('POST', '/availability', { token: emp1Token, body: { title: 'Rogue', type: 'LEAVE', startDate: weekStart, endDate: weekStart } });
    check('employee cannot create availability events', res.status === 403, res.status);

    res = await api('PUT', `/availability/${availabilityId}`, { token: emp1Token, body: { title: 'Rogue' } });
    check('employee cannot edit availability events', res.status === 403, res.status);

    // ------------------------------------------------------------- entries
    section('Time entries: ownership & validation');
    res = await api('POST', '/entries', {
        token: emp1Token,
        body: { projectId, categoryId: 'cat_qa', date: weekStart, durationMinutes: 480, description: 'QA design work', isBillable: true, status: 'SUBMITTED' },
    });
    check('employee can log and submit their own time', res.status === 201 && res.data?.userId === ids.emp1 && res.data?.status === 'SUBMITTED', res);
    check('submitted entry records submittedAt', !!res.data?.submittedAt);
    const emp1Entry1 = res.data?.id;

    res = await api('POST', '/entries', {
        token: emp1Token,
        body: { projectId, categoryId: 'cat_qa', date: weekStart, durationMinutes: 120, userId: ids.emp2, status: 'SUBMITTED' },
    });
    check('employee userId body is ignored (no impersonation)', res.status === 201 && res.data?.userId === ids.emp1, res.data);

    res = await api('POST', '/entries', {
        token: emp1Token,
        body: { projectId, categoryId: 'cat_qa', date: weekStart, durationMinutes: 60, status: 'APPROVED' },
    });
    check('employee cannot self-approve entries', res.status === 403, res.status);

    res = await api('POST', '/entries', { token: emp1Token, body: { projectId, categoryId: 'cat_qa', date: '10/05/2026', durationMinutes: 60 } });
    check('invalid date format is rejected', res.status === 400, res.status);

    res = await api('POST', '/entries', { token: emp1Token, body: { projectId, categoryId: 'cat_qa', date: weekStart, durationMinutes: 2000 } });
    check('duration above 24h is rejected', res.status === 400, res.status);

    res = await api('POST', '/entries', { token: emp1Token, body: { projectId: 'proj_missing', categoryId: 'cat_qa', date: weekStart, durationMinutes: 60 } });
    check('unknown project is rejected', res.status === 400, res.status);

    res = await api('POST', '/entries', {
        token: adminToken,
        body: { userId: ids.emp2, projectId, categoryId: 'cat_qa', date: payrollDay, durationMinutes: 240, description: 'QA admin-entered work', status: 'SUBMITTED' },
    });
    check('admin can log time for an employee', res.status === 201 && res.data?.userId === ids.emp2, res);
    const emp2Entry = res.data?.id;

    res = await api('POST', '/entries', {
        token: adminToken,
        body: { userId: 'ghost-user', projectId, categoryId: 'cat_qa', date: weekDay2, durationMinutes: 60 },
    });
    check('admin entry with unknown user is rejected', res.status === 400, res.status);

    res = await api('GET', `/entries?userId=${encodeURIComponent(ids.emp2)}`, { token: emp1Token });
    check('employee cannot list another employee entries', res.status === 403, res.status);

    res = await api('GET', '/entries', { token: emp1Token });
    check('employee entry list is scoped to self',
        res.status === 200 && res.data.length === 2 && res.data.every(e => e.userId === ids.emp1),
        res.data?.map(e => e.userId));

    res = await api('PUT', `/entries/${emp2Entry}`, { token: emp1Token, body: { durationMinutes: 10 } });
    check('employee cannot edit another employee entry', res.status === 403, res.status);

    res = await api('DELETE', `/entries/${emp2Entry}`, { token: emp1Token });
    check('employee cannot delete another employee entry', res.status === 403, res.status);

    // --------------------------------------------------- threshold alerts
    section('Project threshold alerts');
    res = await api('POST', '/projects', {
        token: adminToken,
        body: { name: 'QA Threshold', clientId, status: 'ACTIVE', estimatedHours: 1, alerts: { budgetThresholdPct: 80 } },
    });
    check('threshold project is created and records its creator',
        res.status === 201 && res.data?.createdBy === ids.admin, res.status);
    const thresholdProjectId = res.data?.id;

    const addThresholdEntry = async (durationMinutes) => api('POST', '/entries', {
        token: adminToken,
        body: { userId: ids.emp1, projectId: thresholdProjectId, categoryId: 'cat_qa', date: weekStart, durationMinutes, description: 'Threshold probe' },
    });

    const adminThresholdAlerts = async () => {
        const result = await api('GET', '/notifications', { token: adminToken });
        return (result.data || []).filter(n => n.type === 'PROJECT_THRESHOLD' && n.title.includes('QA Threshold'));
    };

    const thresholdEntries = [];
    res = await addThresholdEntry(36); // 60% of a 1 hour estimate
    thresholdEntries.push(res.data?.id);
    await sleep(50);
    let alerts = await adminThresholdAlerts();
    check('no alert while usage stays below the threshold', alerts.length === 0, alerts.length);

    res = await addThresholdEntry(18); // 90%
    thresholdEntries.push(res.data?.id);
    await sleep(100);
    alerts = await adminThresholdAlerts();
    check('admin creator is notified when the threshold is crossed',
        alerts.length === 1 && alerts[0].title === 'Project hours threshold: QA Threshold',
        alerts.map(a => a.title));
    check('threshold email is dispatched', alerts[0]?.emailSent === true, alerts[0]?.emailSent);

    res = await api('GET', '/notifications', { token: emp1Token });
    check('threshold alerts go to the creator, not the team',
        (res.data || []).filter(n => n.type === 'PROJECT_THRESHOLD' && n.title.includes('QA Threshold')).length === 0,
        (res.data || []).length);

    res = await addThresholdEntry(12); // 120%
    thresholdEntries.push(res.data?.id);
    await sleep(100);
    alerts = await adminThresholdAlerts();
    check('crossing the estimate sends a critical alert',
        alerts.length === 2 && alerts.some(a => a.title === 'Project over estimate: QA Threshold'),
        alerts.map(a => a.title));

    res = await api('GET', `/projects/${thresholdProjectId}`, { token: adminToken });
    check('alert state is persisted on the project', !!res.data?.alertState?.exceededNotifiedAt, res.data?.alertState);

    res = await addThresholdEntry(6); // 130%
    thresholdEntries.push(res.data?.id);
    await sleep(50);
    alerts = await adminThresholdAlerts();
    check('further time does not spam duplicate alerts', alerts.length === 2, alerts.length);

    res = await api('GET', '/audit-logs?module=PROJECTS', { token: adminToken });
    check('threshold alerts are written to the audit trail', (res.data || []).some(l => l.action === 'ALERT'), res.data?.slice(0, 2));

    for (const entryId of thresholdEntries) {
        await api('DELETE', `/entries/${entryId}`, { token: adminToken });
    }
    res = await addThresholdEntry(54); // 90% again after dropping to 0%
    const reArmedEntryId = res.data?.id;
    await sleep(100);
    alerts = await adminThresholdAlerts();
    check('dropping below the threshold re-arms the alert', alerts.length === 3, alerts.length);

    await api('DELETE', `/entries/${reArmedEntryId}`, { token: adminToken });

    res = await api('GET', '/projects', { token: adminToken });
    const enrichedProject = (res.data || []).find(p => p.id === projectId);
    check('project list enriches client name and live hours',
        enrichedProject?.clientName === 'QA Client' && enrichedProject?.usedHours === 14,
        enrichedProject && { clientName: enrichedProject.clientName, usedHours: enrichedProject.usedHours });

    // ------------------------------------------------- exact time precision
    section('Precision: logged time is never rounded');
    res = await api('POST', '/entries', {
        token: emp1Token,
        body: { projectId, categoryId: 'cat_qa', date: weekStart, durationSeconds: 61.5, description: 'Precision check' },
    });
    check('sub-minute durations are stored exactly',
        res.status === 201 && res.data?.durationMs === 61500 && res.data?.durationSeconds === 61.5 && res.data?.durationMinutes === 1.025,
        res.data && { durationMs: res.data.durationMs, durationSeconds: res.data.durationSeconds, durationMinutes: res.data.durationMinutes });
    const precisionEntryId = res.data?.id;

    res = await api('PUT', `/entries/${precisionEntryId}`, { token: emp1Token, body: { durationMs: 61537 } });
    check('millisecond durations are not floored on edit',
        res.status === 200 && res.data?.durationMs === 61537 && res.data?.durationSeconds === 61.537,
        res.data && { durationMs: res.data.durationMs, durationSeconds: res.data.durationSeconds, durationMinutes: res.data.durationMinutes });

    // ----------------------------------------------------------- approvals
    section('Approvals');
    res = await api('GET', '/approvals', { token: adminToken });
    const approvals = Array.isArray(res.data) ? res.data : [];
    const emp1Approval = approvals.find(a => a.employeeId === ids.emp1);
    const emp2Approval = approvals.find(a => a.employeeId === ids.emp2);
    check('approvals are derived from real submitted entries', res.status === 200 && !!emp1Approval && !!emp2Approval, approvals.map(a => a.employeeId));
    check('approval totals match logged time', emp1Approval?.totalHours === 10 && emp1Approval?.billableHours === 10, emp1Approval && { totalHours: emp1Approval.totalHours, billableHours: emp1Approval.billableHours });
    check('approval carries per-entry detail', emp1Approval?.entries?.length === 2 && emp1Approval.entries[0].projectName === 'QA Project', emp1Approval?.entries);
    check('approval ids survive slashes in employee ids', emp1Approval?.id?.includes('~2f') && !emp1Approval.id.includes('/'), emp1Approval?.id);
    check('approval cost uses the employee hourly cost rate', emp1Approval?.totalCost === 5000, emp1Approval?.totalCost);
    check('approval billable value uses the project rate', emp1Approval?.billableValue === 12000, emp1Approval?.billableValue);
    check('approval totals keep exact seconds',
        emp1Approval?.totalSeconds === 36000 && emp1Approval?.billableSeconds === 36000,
        emp1Approval && { totalSeconds: emp1Approval.totalSeconds, billableSeconds: emp1Approval.billableSeconds });
    check('approval entry detail keeps exact seconds', emp1Approval?.entries?.[0]?.durationSeconds === 28800, emp1Approval?.entries?.[0]?.durationSeconds);

    res = await api('PUT', `/approvals/${emp1Approval.id}`, { token: adminToken, body: { status: 'APPROVED' } });
    check('admin can approve a weekly timesheet', res.status === 200 && res.data?.status === 'APPROVED', res.status);

    res = await api('PUT', `/approvals/${emp1Approval.id}`, { token: emp1Token, body: { status: 'APPROVED' } });
    check('employee cannot approve timesheets', res.status === 403, res.status);

    res = await api('PUT', `/approvals/${emp1Approval.id}`, { token: adminToken, body: { status: 'BOGUS' } });
    check('invalid approval status is rejected', res.status === 400, res.status);

    res = await api('PUT', `/entries/${emp1Entry1}`, { token: emp1Token, body: { durationMinutes: 30 } });
    check('approved entries are locked for employees', res.status === 403, res.status);

    res = await api('DELETE', `/entries/${emp1Entry1}`, { token: emp1Token });
    check('approved entries cannot be deleted by employees', res.status === 403, res.status);

    res = await api('GET', '/notifications', { token: emp1Token });
    const approvalNotifications = (res.data || []).filter(n => n.type === 'APPROVAL');
    check('approval notifies the employee', res.status === 200 && approvalNotifications.length >= 1, res.data);

    res = await api('POST', '/notifications', { token: emp1Token, body: { userId: ids.emp2, title: 'Rogue', message: 'Rogue' } });
    check('employee cannot send notifications', res.status === 403, res.status);

    res = await api('PUT', '/notifications/read-all', { token: emp1Token });
    check('employee can mark their notifications read', res.status === 200, res.status);

    // ------------------------------------------------------------- payroll
    section('Payroll');
    res = await api('PUT', `/users/${encodeURIComponent(ids.emp2)}`, { token: adminToken, body: { hourlyCostRate: 600 } });
    check('admin can set an employee cost rate', res.status === 200 && res.data?.hourlyCostRate === 600, res);

    res = await api('GET', '/payroll/rates', { token: adminToken });
    const rates = Array.isArray(res.data) ? res.data : [];
    const emp1Rate = rates.find(r => r.employeeId === ids.emp1);
    const emp3Rate = rates.find(r => r.employeeId === ids.emp3);
    check('payroll rates come from the employee profile', emp1Rate?.hourlyRate === 500 && emp1Rate?.source === 'EMPLOYEE_PROFILE', emp1Rate);
    check('missing rates are flagged, not invented', emp3Rate?.hourlyRate === 0 && emp3Rate?.source === 'MISSING', emp3Rate);

    res = await api('POST', '/payroll/calculate', { token: adminToken, body: { period } });
    check('admin can calculate payroll', res.status === 200 && res.data?.totalEmployees === 2, res.data);
    const runId = res.data?.id;
    check('payroll run records who generated it', res.data?.generatedBy === 'QA Admin', res.data?.generatedBy);

    res = await api('GET', `/payroll/runs/${runId}/records`, { token: adminToken });
    const records = Array.isArray(res.data) ? res.data : [];
    const emp1Record = records.find(r => r.employeeId === ids.emp1);
    const emp2Record = records.find(r => r.employeeId === ids.emp2);
    check('payroll pays only approved hours', emp1Record?.approvedHours === 10 && emp1Record?.basePay === 5000, emp1Record && { approvedHours: emp1Record.approvedHours, basePay: emp1Record.basePay });
    check('unapproved submitted time is excluded from pay', emp2Record?.totalHours === 4 && emp2Record?.approvedHours === 0 && emp2Record?.basePay === 0, emp2Record && { totalHours: emp2Record.totalHours, approvedHours: emp2Record.approvedHours, basePay: emp2Record.basePay });
    check('payroll records keep exact approved seconds',
        emp1Record?.approvedSeconds === 36000 && emp2Record?.totalSeconds === 14400,
        { emp1ApprovedSeconds: emp1Record?.approvedSeconds, emp2TotalSeconds: emp2Record?.totalSeconds });

    res = await api('GET', '/payroll/runs', { token: adminToken });
    const runSummary = (res.data || []).find(r => r.id === runId);
    check('payroll run totals keep exact seconds',
        runSummary?.totalApprovedSeconds === 36000 && runSummary?.totalApprovedHours === 10,
        runSummary && { seconds: runSummary.totalApprovedSeconds, hours: runSummary.totalApprovedHours });

    res = await api('POST', '/entries', {
        token: adminToken,
        body: { userId: ids.emp1, projectId, categoryId: 'cat_qa', date: weekStart, durationSeconds: 3654, status: 'APPROVED', isBillable: true },
    });
    check('admin can log approved time with exact seconds', res.status === 201 && res.data?.durationMs === 3654000, res.data && { durationMs: res.data.durationMs });
    const extraApprovedId = res.data?.id;

    await api('POST', '/payroll/calculate', { token: adminToken, body: { period } });
    res = await api('GET', `/payroll/runs/${runId}/records`, { token: adminToken });
    const recalcEmp1 = (res.data || []).find(r => r.employeeId === ids.emp1);
    check('unlocked payroll recalculates from the latest approved time', recalcEmp1?.approvedSeconds === 39654, recalcEmp1?.approvedSeconds);
    check('payroll pays exact seconds instead of rounding to 6-minute blocks', recalcEmp1?.basePay === 5507.5, recalcEmp1?.basePay);

    res = await api('DELETE', `/entries/${extraApprovedId}`, { token: adminToken });
    check('admin can remove an approved test entry', res.status === 200, res.status);

    res = await api('POST', '/payroll/calculate', { token: adminToken, body: { period } });
    check('recalculating the same period is idempotent', res.status === 200 && res.data?.id === runId && res.data?.totalApprovedSeconds === 36000, res.data);

    res = await api('POST', `/payroll/runs/${runId}/lock`, { token: adminToken });
    check('admin can lock a payroll run', res.status === 200 && res.data?.isLocked === true, res.status);

    res = await api('PUT', `/payroll/records/${encodeURIComponent(emp1Record.id)}`, { token: adminToken, body: { bonus: 1000 } });
    check('locked payroll records cannot be edited', res.status === 409, res.status);

    // ---------------------------------------------------- timesheet locking
    section('Timesheet locking');
    const lockDate = addDays(weekStart, -14);
    res = await api('POST', '/entries', {
        token: adminToken,
        body: { userId: ids.emp2, projectId, categoryId: 'cat_qa', date: lockDate, durationSeconds: 900, status: 'APPROVED' },
    });
    check('admin can approve an entry for a past week', res.status === 201 && res.data?.status === 'APPROVED', res.status);
    const lockEntryId = res.data?.id;

    res = await api('POST', '/entries/lock', { token: emp1Token, body: { dateFrom: lockDate, dateTo: lockDate } });
    check('employees cannot lock timesheets', res.status === 403, res.status);

    res = await api('POST', '/entries/lock', { token: adminToken, body: { dateFrom: lockDate, dateTo: lockDate } });
    check('admin can lock approved entries in a date range', res.status === 200 && res.data?.locked === 1, res.data);

    res = await api('GET', `/entries?userId=${encodeURIComponent(ids.emp2)}&date=${lockDate}`, { token: adminToken });
    check('locked entries are marked LOCKED', (res.data || []).find(e => e.id === lockEntryId)?.status === 'LOCKED', res.data);

    await api('DELETE', `/entries/${lockEntryId}`, { token: adminToken });

    // ------------------------------------------------------------- billing
    section('Billing');
    res = await api('POST', '/invoices', { token: adminToken, body: { clientId, clientName: 'QA Client', totalAmount: 1000, invoiceNo: 'QA-INV-1' } });
    check('admin can create an invoice', res.status === 201 && res.data?.balanceAmount === 1000, res.data);
    const invoiceId = res.data?.id;

    res = await api('GET', '/invoices', { token: emp1Token });
    check('employee cannot read invoices', res.status === 403, res.status);

    res = await api('GET', '/invoices/next-number', { token: adminToken });
    check('invoice numbers come from a server-side sequence', res.status === 200 && /^INV-\d{4}-\d{4}$/.test(res.data?.invoiceNo || ''), res.data);
    const nextInvoiceNoPreview = res.data?.invoiceNo;

    res = await api('POST', '/invoices', { token: adminToken, body: { clientId, clientName: 'QA Client', totalAmount: 500 } });
    check('server assigns the next invoice number when none is supplied',
        res.status === 201 && res.data?.invoiceNo === nextInvoiceNoPreview,
        { invoiceNo: res.data?.invoiceNo, expected: nextInvoiceNoPreview });

    res = await api('POST', `/invoices/${invoiceId}/payments`, { token: adminToken, body: { amount: 1500 } });
    check('overpayment is rejected', res.status === 400, res.status);

    res = await api('POST', `/invoices/${invoiceId}/payments`, { token: adminToken, body: { amount: -50 } });
    check('non-positive payment is rejected', res.status === 400, res.status);

    res = await api('POST', `/invoices/${invoiceId}/payments`, { token: adminToken, body: { amount: 400 } });
    check('partial payment marks the invoice PARTIAL', res.status === 201 && res.data?.status === 'PARTIAL' && res.data?.balanceAmount === 600, res.data);

    res = await api('POST', `/invoices/${invoiceId}/payments`, { token: adminToken, body: { amount: 600 } });
    check('settling the balance marks the invoice PAID', res.status === 201 && res.data?.status === 'PAID' && res.data?.balanceAmount === 0, res.data);

    res = await api('PUT', `/invoices/${invoiceId}`, { token: adminToken, body: { status: 'SENT' } });
    check('paid invoices cannot be reopened', res.status === 409, res.status);

    res = await api('POST', '/invoices', {
        token: adminToken,
        body: {
            clientId,
            projectId,
            invoiceNo: 'QA-INV-2',
            items: [
                { description: 'Design hours', quantity: 2.5, unitPrice: 400 },
                { description: 'Review', quantity: 1, unitPrice: 600 },
            ],
            taxAmount: 50,
            discount: 25,
            status: 'SENT',
            dueDate: '2020-01-01',
        },
    });
    check('invoice totals are computed from line items',
        res.status === 201 && res.data?.subtotal === 1600 && res.data?.taxAmount === 50 && res.data?.totalAmount === 1625 && res.data?.balanceAmount === 1625,
        res.data && { subtotal: res.data.subtotal, tax: res.data.taxAmount, total: res.data.totalAmount, balance: res.data.balanceAmount });
    check('invoice currency defaults to the client currency', res.data?.currency === 'INR', res.data?.currency);
    check('invoice resolves client and project names',
        res.data?.clientName === 'QA Client Pvt Ltd' && res.data?.projectName === 'QA Project',
        { clientName: res.data?.clientName, projectName: res.data?.projectName });
    check('past-due sent invoices read as OVERDUE', res.data?.status === 'OVERDUE', res.data?.status);
    const itemInvoiceId = res.data?.id;

    res = await api('GET', `/invoices/${itemInvoiceId}`, { token: adminToken });
    check('invoice detail keeps the normalized shape',
        res.status === 200 && res.data?.items?.length === 2 && res.data?.currency === 'INR' && res.data?.balanceAmount === 1625,
        res.data && { items: res.data.items?.length, currency: res.data.currency, balance: res.data.balanceAmount });

    res = await api('POST', `/invoices/${itemInvoiceId}/payments`, { token: adminToken, body: { amount: 625 } });
    check('paying part of a normalized invoice leaves a balance',
        res.status === 201 && res.data?.status === 'PARTIAL' && res.data?.balanceAmount === 1000,
        res.data && { status: res.data.status, balance: res.data.balanceAmount });

    res = await api('GET', '/invoices', { token: adminToken });
    const listedItemInvoice = (res.data || []).find(i => i.id === itemInvoiceId);
    check('invoice list returns every row with a currency',
        res.status === 200 && (res.data || []).every(i => typeof i.currency === 'string' && i.currency.length === 3),
        (res.data || []).map(i => ({ invoiceNo: i.invoiceNo, currency: i.currency })));
    check('listed invoice still reports the amount already paid',
        listedItemInvoice?.paidAmount === 625, listedItemInvoice?.paidAmount);

    // ------------------------------------------------------- timers / clock
    section('Timers: server-authoritative clock');

    res = await api('POST', '/timers/start', { token: emp1Token, body: { projectId, categoryId: 'cat_qa', userId: ids.emp2 } });
    check('employee timer start ignores other userId', res.status === 200 && res.data?.userId === ids.emp1, res.data);

    res = await api('GET', `/timers/active/${encodeURIComponent(ids.emp2)}`, { token: emp1Token });
    check('employee cannot view another employee timer', res.status === 403, res.status);

    res = await api('GET', '/timers/active', { token: emp1Token });
    check('employee cannot view the live timer board', res.status === 403, res.status);

    res = await api('GET', '/timers/active', { token: adminToken });
    check('admin can view the live timer board', res.status === 200 && Array.isArray(res.data) && res.data.some(t => t.userId === ids.emp1), res.status);

    res = await api('POST', '/timers/start', { token: emp1Token, body: { projectId: 'proj_missing', categoryId: 'cat_qa' } });
    check('timer start with unknown project is rejected', res.status === 400, res.status);

    await sleep(1200);
    res = await api('GET', `/timers/active/${encodeURIComponent(ids.emp1)}`, { token: emp1Token });
    const runningElapsed = res.data?.elapsedMs;
    check('the running clock is measured by the server', res.status === 200 && runningElapsed >= 1200 && runningElapsed < 5000, runningElapsed);
    check('the running clock reports server time for client sync',
        !!res.data?.serverTime && !Number.isNaN(Date.parse(res.data.serverTime)), res.data?.serverTime);

    res = await api('POST', '/timers/pause', { token: emp1Token });
    const pausedElapsed = res.data?.elapsedMs;
    check('pausing stores the accumulated time',
        res.status === 200 && res.data?.status === 'PAUSED' && pausedElapsed >= 1200,
        res.data && { status: res.data.status, elapsedMs: pausedElapsed });

    await sleep(400);
    res = await api('GET', `/timers/active/${encodeURIComponent(ids.emp1)}`, { token: emp1Token });
    check('a paused clock does not keep counting', Math.abs((res.data?.elapsedMs || 0) - pausedElapsed) < 50,
        { before: pausedElapsed, after: res.data?.elapsedMs });

    res = await api('POST', '/timers/resume', { token: emp1Token });
    check('resuming keeps previously accumulated time',
        res.status === 200 && res.data?.status === 'RUNNING' && res.data?.elapsedMs >= pausedElapsed,
        res.data && { status: res.data.status, elapsedMs: res.data.elapsedMs });

    await sleep(700);
    res = await api('POST', '/timers/stop', { token: emp1Token, body: { notes: 'QA timer entry' } });
    const timerEntry = res.data || {};
    check('stopping a timer creates a persisted entry',
        res.status === 200 && timerEntry.userId === ids.emp1 && timerEntry.status === 'DRAFT', timerEntry);
    check('a stopped timer keeps exact milliseconds',
        Number.isInteger(timerEntry.durationMs) && timerEntry.durationMs >= pausedElapsed + 600,
        { durationMs: timerEntry.durationMs, pausedElapsed });
    check('stopped timer seconds and minutes are not floored',
        Math.abs(timerEntry.durationSeconds * 1000 - timerEntry.durationMs) <= 1 &&
        Math.abs(timerEntry.durationMinutes * 60000 - timerEntry.durationMs) <= 60,
        { durationMs: timerEntry.durationMs, durationSeconds: timerEntry.durationSeconds, durationMinutes: timerEntry.durationMinutes });
    const timerEntryId = timerEntry.id;

    res = await api('PUT', `/entries/${timerEntryId}`, { token: emp1Token, body: { status: 'SUBMITTED' } });
    check('employee can submit their timer entry', res.status === 200 && res.data?.status === 'SUBMITTED', res.status);

    res = await api('POST', '/timers/start', { token: emp1Token, body: { projectId, categoryId: 'cat_qa' } });
    check('starting a timer returns a fresh timer', res.status === 200 && res.data?.status === 'RUNNING', res.status);
    await sleep(1100);
    res = await api('POST', '/timers/start', { token: emp1Token, body: { projectId, categoryId: 'cat_qa' } });
    const finalized = res.data?.finalizedEntry;
    check('replacing a running timer finalizes it instead of dropping time',
        res.status === 200 && !!finalized && finalized.durationMs >= 1000 &&
        Math.abs(finalized.durationSeconds * 1000 - finalized.durationMs) <= 1,
        finalized);
    check('the replacement timer starts from zero', res.data?.elapsedMs < 1000, res.data?.elapsedMs);

    res = await api('POST', '/timers/stop', { token: emp1Token, body: {} });
    check('sub-second timers are discarded without logging noise', res.status === 200 && res.data?.discarded === true, res.data);

    res = await api('GET', `/timers/active/${encodeURIComponent(ids.emp1)}`, { token: emp1Token });
    check('no timer is left active after stopping', res.status === 200 && res.data === null, res.data);

    // ---------------------------------------------------------- audit trail
    section('Audit trail');
    res = await api('GET', '/audit-logs?limit=1000', { token: adminToken });
    const logs = Array.isArray(res.data) ? res.data : [];
    check('admin can read audit logs', res.status === 200 && logs.length > 20, logs.length);
    check('failed logins are audited', logs.some(l => l.action === 'FAILED_LOGIN' && l.severity === 'WARNING'));
    check('successful logins are audited', logs.some(l => l.action === 'LOGIN'));
    check('approvals are audited', logs.some(l => l.module === 'TIMESHEET' && l.action === 'APPROVE'));
    check('payroll lock is audited', logs.some(l => l.module === 'PAYROLL' && l.action === 'LOCK'));
    check('log entries carry request metadata', logs.every(l => !!l.metadata && typeof l.metadata.ipAddress === 'string'));
    check('log entries carry an actor', logs.every(l => !!l.performedBy && !!l.performedBy.name));

    res = await api('GET', '/audit-logs?module=PAYROLL', { token: adminToken });
    check('audit logs can be filtered by module', res.status === 200 && res.data.length > 0 && res.data.every(l => l.module === 'PAYROLL'), res.status);

    // -------------------------------------------------------------- settings
    section('Settings');
    res = await api('PUT', '/settings', { token: adminToken, body: { general: { companyName: 'QA Co' }, notifications: { emailEnabled: false } } });
    check('admin can save settings', res.status === 200 && res.data?.general?.companyName === 'QA Co', res.data);

    res = await api('GET', '/settings', { token: emp1Token });
    check('settings persist and are shared', res.data?.general?.companyName === 'QA Co', res.data);

    res = await api('PUT', '/settings', { token: adminToken, body: { general: { timezone: 'Asia/Kolkata' } } });
    check('partial settings saves merge instead of replacing the section',
        res.status === 200 && res.data?.general?.companyName === 'QA Co' && res.data?.general?.timezone === 'Asia/Kolkata',
        res.data);
    check('previously saved settings survive a partial save', res.data?.notifications?.emailEnabled === false, res.data?.notifications);

    // ------------------------------------------------------------ unknown API
    res = await api('GET', '/definitely-not-a-route', { token: adminToken });
    check('unknown API routes return JSON 404', res.status === 404 && res.data?.error === 'API endpoint not found', res);

    // ----------------------------------------------------------- persistence
    section('Persistence across restart');
    await stopServer();

    const persisted = JSON.parse(fs.readFileSync(DB_FILE, 'utf-8'));
    check('entries are persisted to disk', persisted.entries.length === 6, persisted.entries.length);
    check('millisecond precision is persisted', persisted.entries.some(e => e.durationMs === 61537), persisted.entries.map(e => e.durationMs));
    check('audit logs are persisted to disk', persisted.auditLogs.length > 20, persisted.auditLogs.length);
    check('approval result is persisted on entries', persisted.entries.filter(e => e.status === 'APPROVED').length === 2, persisted.entries.map(e => e.status));
    const persistedInvoice = persisted.invoices.find(i => i.id === invoiceId);
    check('invoice payment is persisted', persistedInvoice?.status === 'PAID' && persistedInvoice?.payments?.length === 2, persistedInvoice);
    check('invoice items and totals are stored', persisted.invoices.some(i => i.items?.length === 2 && i.totalAmount === 1625), persisted.invoices.map(i => ({ id: i.id, total: i.totalAmount, items: i.items?.length })));
    check('payroll run is persisted as locked', persisted.payrollRuns.length === 1 && persisted.payrollRuns[0].isLocked === true, persisted.payrollRuns);
    check('settings are persisted', persisted.settings?.general?.companyName === 'QA Co', persisted.settings);

    startServer();
    await waitForServer();

    res = await loginAs('qa.admin@example.test');
    check('admin can sign in after restart', res.status === 200 && !!res.data?.accessToken, res.status);
    const adminToken2 = res.data?.accessToken;

    res = await api('GET', '/approvals', { token: adminToken2 });
    const persistedApproval = (res.data || []).find(a => a.employeeId === ids.emp1);
    const persistedApproved = (persistedApproval?.entries || []).filter(e => e.status === 'APPROVED');
    check('approved entries survive restart', persistedApproved.length === 2, persistedApproval?.entries?.map(e => e.status));
    check('a late submission reopens the weekly approval', persistedApproval?.status === 'SUBMITTED', persistedApproval?.status);

    const expectedWeeklySeconds = persisted.entries
        .filter(e => e.userId === ids.emp1 && e.status !== 'DRAFT' && mondayOf(new Date(`${e.date}T00:00:00Z`)) === weekStart)
        .reduce((sum, e) => sum + (typeof e.durationMs === 'number' ? e.durationMs / 1000 : (Number(e.durationSeconds) || 0)), 0);
    check('approval totals preserve the exact seconds employees logged',
        Math.abs((persistedApproval?.totalSeconds || 0) - expectedWeeklySeconds) < 0.01,
        { approvalSeconds: persistedApproval?.totalSeconds, expected: expectedWeeklySeconds });

    res = await api('GET', '/payroll/runs', { token: adminToken2 });
    check('payroll runs survive restart', res.data?.[0]?.isLocked === true, res.status);

    res = await api('GET', '/invoices', { token: adminToken2 });
    const restartedInvoice = (res.data || []).find(i => i.id === invoiceId);
    check('invoices survive restart', restartedInvoice?.status === 'PAID' && restartedInvoice?.currency === 'INR', restartedInvoice && { status: restartedInvoice.status, currency: restartedInvoice.currency });

    res = await api('GET', '/audit-logs?module=SETTINGS', { token: adminToken2 });
    check('audit history survives restart', res.status === 200 && res.data.some(l => l.action === 'UPDATE'), res.status);

    res = await api('GET', '/entries', { token: emp1Token });
    check('old access token is still accepted after restart', res.status === 200, res.status);

    await stopServer();
}

main()
    .catch(async error => {
        results.fail += 1;
        results.failures.push({ name: 'suite crashed', detail: error.message });
        console.error(`\n  FAIL  suite crashed -> ${error.message}`);
        if (serverLog.length) console.error(`\n--- server log tail ---\n${serverLog.join('').slice(-4000)}`);
        await stopServer();
    })
    .finally(() => {
        if (fs.existsSync(DB_FILE)) {
            if (results.fail === 0) {
                fs.unlinkSync(DB_FILE);
            } else {
                console.log(`\nQA database kept for inspection: ${DB_FILE}`);
            }
        }
        console.log(`\n${'='.repeat(60)}`);
        console.log(`  QA RESULT: ${results.pass} passed, ${results.fail} failed`);
        if (results.failures.length) {
            console.log('\n  Failures:');
            results.failures.forEach(f => console.log(`   - ${f.name}`));
        }
        console.log(`${'='.repeat(60)}\n`);
        process.exit(results.fail === 0 ? 0 : 1);
    });
