#!/usr/bin/env node
/*
 * Isolated end-to-end API & DB QA for the Calendar Events module.
 * Spins up server/server.cjs in a throwaway PostgreSQL schema under TZ=Asia/Kolkata
 * and verifies schema CHECK constraints, exact DATE handling, ordering, filtering,
 * role-based access control (Admin write vs Employee read-only), and audit logs.
 *
 *   node server/scripts/qa-calendar.cjs
 */
const fs = require('fs');
const net = require('net');
const path = require('path');
const { spawn } = require('child_process');
const bcrypt = require('bcryptjs');

require('dotenv').config({ path: path.join(__dirname, '..', '..', '.env'), quiet: true });
const { Pool, types } = require('pg');
types.setTypeParser(1082, val => val);

const ROOT = path.join(__dirname, '..', '..');
const SERVER_ENTRY = path.join(ROOT, 'server', 'server.cjs');
const SCHEMA_NAME = `qa_cal_${Date.now()}`;
const PASSWORD = 'CalPass@2027';

let BASE = '';
let serverProcess = null;
const serverLog = [];
const results = { pass: 0, fail: 0 };

function section(title) {
    console.log(`\n${title}`);
}

function check(name, ok, detail) {
    if (ok) {
        results.pass += 1;
        console.log(`  PASS  ${name}`);
    } else {
        results.fail += 1;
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
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(15000),
    });
    const data = await res.json().catch(() => null);
    return { status: res.status, data };
}

const freePort = () => new Promise((resolve, reject) => {
    const probe = net.createServer();
    probe.unref();
    probe.on('error', reject);
    probe.listen(0, '127.0.0.1', () => {
        const { port } = probe.address();
        probe.close(() => resolve(port));
    });
});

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
    const cap = d => serverLog.push(d.toString());
    serverProcess.stdout.on('data', cap);
    serverProcess.stderr.on('data', cap);
}

async function waitForServer() {
    for (let i = 0; i < 80; i += 1) {
        if (serverProcess && serverProcess.exitCode !== null) {
            throw new Error(`Server exited early:\n${serverLog.join('')}`);
        }
        try {
            const res = await fetch(`${BASE}/health`, { signal: AbortSignal.timeout(1000) });
            if (res.ok) return;
        } catch {
            // waiting
        }
        await new Promise(r => setTimeout(r, 200));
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
    const adminPool = new Pool({ connectionString: process.env.DATABASE_URL });
    let pool = null;

    try {
        await adminPool.query(`CREATE SCHEMA "${SCHEMA_NAME}"`);
        pool = new Pool({ connectionString: process.env.DATABASE_URL, options: `-c search_path=${SCHEMA_NAME}` });
        const schemaSql = fs.readFileSync(path.join(ROOT, 'server', 'schema.sql'), 'utf-8');
        await pool.query(schemaSql);

        const hash = bcrypt.hashSync(PASSWORD, 4);
        await pool.query(
            `INSERT INTO users (id, employee_code, name, email, password_hash, role, department, designation, avatar_initials, status)
             VALUES
               ('CAL_ADM', 'CADM-01', 'Calendar Admin', 'cal.admin@example.test', $1, 'ADMIN', 'Mgmt', 'Director', 'CA', 'ACTIVE'),
               ('CAL_EMP', 'CEMP-01', 'Calendar Employee', 'cal.emp@example.test', $1, 'EMPLOYEE', 'Eng', 'Engineer', 'CE', 'ACTIVE')`,
            [hash]
        );
        await pool.query(
            `INSERT INTO clients (id, client_name, country, default_currency, status)
             VALUES ('CAL_CL', 'Calendar Client', 'India', 'INR', 'ACTIVE')`
        );
        await pool.query(
            `INSERT INTO projects (id, project_code, title, client_id, currency_code, manual_project_cost, manual_exchange_rate, base_revenue_locked, status, start_date)
             VALUES ('CAL_PRJ', 'CAL-27-01', 'Calendar Tower', 'CAL_CL', 'INR', 100000, 1, 100000, 'ACTIVE', '2027-01-01')`
        );

        const port = await freePort();
        BASE = `http://127.0.0.1:${port}/api`;
        startServer(port);
        await waitForServer();

        section('Auth & Unauthenticated Access');
        check('unauthenticated GET /calendar blocked with 401', (await api('GET', '/calendar')).status === 401);
        const admLogin = await api('POST', '/auth/login', { body: { email: 'cal.admin@example.test', password: PASSWORD } });
        const empLogin = await api('POST', '/auth/login', { body: { email: 'cal.emp@example.test', password: PASSWORD } });
        check('admin and employee logins succeed', admLogin.status === 200 && empLogin.status === 200);
        const adminToken = admLogin.data.accessToken;
        const empToken = empLogin.data.accessToken;

        section('Validation & DB Constraints');
        check('blank title rejected with 400',
            (await api('POST', '/calendar', { token: adminToken, body: { title: '   ', eventDate: '2027-01-12' } })).status === 400);
        check('invalid calendar date 2027-02-30 rejected with 400',
            (await api('POST', '/calendar', { token: adminToken, body: { title: 'Bad Date', eventDate: '2027-02-30' } })).status === 400);
        check('invalid eventType rejected with 400',
            (await api('POST', '/calendar', { token: adminToken, body: { title: 'Bad Type', eventDate: '2027-01-12', eventType: 'PARTY' } })).status === 400);
        check('endTime without startTime rejected with 400',
            (await api('POST', '/calendar', { token: adminToken, body: { title: 'Missing Start', eventDate: '2027-01-12', endTime: '12:00' } })).status === 400);
        check('endTime <= startTime rejected with 400',
            (await api('POST', '/calendar', { token: adminToken, body: { title: 'Inverted Time', eventDate: '2027-01-12', startTime: '14:00', endTime: '13:00' } })).status === 400);
        check('unknown linked projectId rejected with 400',
            (await api('POST', '/calendar', { token: adminToken, body: { title: 'Bad Project', eventDate: '2027-01-12', projectId: 'missing' } })).status === 400);

        let dbConstraintErr = null;
        try {
            await pool.query(
                `INSERT INTO calendar_events (id, title, event_date, start_time, end_time, is_all_day, event_type)
                 VALUES ('bad_db', 'Bad DB', '2027-01-12', '15:00:00', '14:00:00', FALSE, 'MEETING')`
            );
        } catch (err) {
            dbConstraintErr = err.code;
        }
        check('PostgreSQL CHECK constraint rejects end_time <= start_time', dbConstraintErr === '23514', dbConstraintErr);

        section('Admin Event Creation & Stacked Ordering (TZ=Asia/Kolkata)');
        const eLate = await api('POST', '/calendar', {
            token: adminToken,
            body: {
                title: 'Late Afternoon Deadline',
                description: 'Deliver IFC package',
                eventDate: '2027-01-01',
                startTime: '16:30',
                endTime: '17:30',
                eventType: 'DEADLINE',
                location: 'Portal',
                projectId: 'CAL_PRJ',
            },
        });
        const eMorning = await api('POST', '/calendar', {
            token: adminToken,
            body: {
                title: 'Morning Kickoff',
                eventDate: '2027-01-01',
                startTime: '09:30',
                endTime: '10:30',
                eventType: 'MEETING',
                location: 'Conference Room A',
            },
        });
        const eAllDay = await api('POST', '/calendar', {
            token: adminToken,
            body: {
                title: 'New Year All-Day Block',
                eventDate: '2027-01-01',
                isAllDay: true,
                eventType: 'HOLIDAY',
            },
        });
        check('creates timed DEADLINE linked to project with exact 2027-01-01 date',
            eLate.status === 201 && eLate.data.eventDate === '2027-01-01' &&
            eLate.data.startTime === '16:30' && eLate.data.endTime === '17:30' &&
            eLate.data.projectCode === 'CAL-27-01' && eLate.data.createdByName === 'Calendar Admin',
            eLate.data);
        check('creates morning MEETING and all-day HOLIDAY on same date',
            eMorning.status === 201 && eAllDay.status === 201 &&
            eAllDay.data.isAllDay === true && eAllDay.data.startTime === null,
            { m: eMorning.status, a: eAllDay.status });

        section('Querying, Filtering & Employee Read-Only Enforcement');
        const empMonth = await api('GET', '/calendar?month=2027-01', { token: empToken });
        check('employee can read month events ordered all-day first, then chronological',
            empMonth.status === 200 && empMonth.data.length === 3 &&
            empMonth.data[0].id === eAllDay.data.id &&
            empMonth.data[1].id === eMorning.data.id &&
            empMonth.data[2].id === eLate.data.id,
            empMonth.data);

        const dateQuery = await api('GET', '/calendar?date=2027-01-01&eventType=DEADLINE', { token: empToken });
        check('date + eventType filter returns exact matching event',
            dateQuery.status === 200 && dateQuery.data.length === 1 && dateQuery.data[0].id === eLate.data.id,
            dateQuery.data);

        const empSingle = await api('GET', `/calendar/${eLate.data.id}`, { token: empToken });
        check('employee can read single event extended details', empSingle.status === 200 && empSingle.data.description === 'Deliver IFC package');

        check('invalid month query rejected with 400', (await api('GET', '/calendar?month=2027-13', { token: empToken })).status === 400);
        check('invalid date query rejected with 400', (await api('GET', '/calendar?date=invalid', { token: empToken })).status === 400);
        check('inverted startDate/endDate query rejected with 400', (await api('GET', '/calendar?startDate=2027-02-01&endDate=2027-01-01', { token: empToken })).status === 400);

        check('employee blocked from POST /calendar (403)',
            (await api('POST', '/calendar', { token: empToken, body: { title: 'Sneaky', eventDate: '2027-01-10' } })).status === 403);
        check('employee blocked from PUT /calendar/:id (403)',
            (await api('PUT', `/calendar/${eMorning.data.id}`, { token: empToken, body: { title: 'Hacked' } })).status === 403);
        check('employee blocked from PATCH /calendar/:id (403)',
            (await api('PATCH', `/calendar/${eMorning.data.id}`, { token: empToken, body: { title: 'Hacked' } })).status === 403);
        check('employee blocked from DELETE /calendar/:id (403)',
            (await api('DELETE', `/calendar/${eMorning.data.id}`, { token: empToken })).status === 403);

        section('Admin Edit, Delete & Audit Logs');
        const updated = await api('PUT', `/calendar/${eMorning.data.id}`, {
            token: adminToken,
            body: { title: 'Updated Kickoff', startTime: '10:00', endTime: '11:30', location: 'Room C' },
        });
        check('admin PUT updates title, time, and location',
            updated.status === 200 && updated.data.title === 'Updated Kickoff' &&
            updated.data.startTime === '10:00' && updated.data.endTime === '11:30' && updated.data.location === 'Room C',
            updated.data);

        const patchedAllDay = await api('PATCH', `/calendar/${eMorning.data.id}`, {
            token: adminToken,
            body: { isAllDay: true },
        });
        check('admin PATCH switching to all-day clears start/end times',
            patchedAllDay.status === 200 && patchedAllDay.data.isAllDay === true &&
            patchedAllDay.data.startTime === null && patchedAllDay.data.endTime === null,
            patchedAllDay.data);

        const delRes = await api('DELETE', `/calendar/${eMorning.data.id}`, { token: adminToken });
        check('admin DELETE removes event and repeat GET returns 404',
            delRes.status === 200 && (await api('GET', `/calendar/${eMorning.data.id}`, { token: adminToken })).status === 404);

        const auditLogs = (await pool.query(
            `SELECT action FROM audit_logs WHERE target->>'type' = 'CALENDAR_EVENT' ORDER BY timestamp ASC`
        )).rows.map(r => r.action);
        check('audit_logs records CREATE, UPDATE, and DELETE calendar actions',
            auditLogs.includes('CREATE') && auditLogs.includes('UPDATE') && auditLogs.includes('DELETE'),
            auditLogs);

        await stopServer();
    } catch (err) {
        results.fail += 1;
        console.error('\n  FAIL  Calendar QA error ->', err);
        if (serverLog.length) console.error(serverLog.join(''));
    } finally {
        await stopServer();
        if (pool) await pool.end();
        await adminPool.query(`DROP SCHEMA IF EXISTS "${SCHEMA_NAME}" CASCADE`).catch(() => {});
        await adminPool.end();
        console.log(`\n${'='.repeat(60)}`);
        console.log(`  CALENDAR QA RESULT: ${results.pass} passed, ${results.fail} failed`);
        console.log(`${'='.repeat(60)}\n`);
        process.exit(results.fail === 0 ? 0 : 1);
    }
}

main().catch(err => {
    console.error('Calendar QA crashed:', err);
    process.exit(1);
});
