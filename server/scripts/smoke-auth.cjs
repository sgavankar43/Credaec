#!/usr/bin/env node
// Read-only authenticated smoke test against a running PMS server.
//   SMOKE_BASE_URL=http://localhost:5174 SMOKE_EMAIL=... SMOKE_PASSWORD=... node server/scripts/smoke-auth.cjs

const BASE = (process.env.SMOKE_BASE_URL || 'http://127.0.0.1:5174').replace(/\/+$/, '');
const EMAIL = process.env.SMOKE_EMAIL;
const PASSWORD = process.env.SMOKE_PASSWORD;

if (!EMAIL || !PASSWORD) {
    console.error('SMOKE_EMAIL and SMOKE_PASSWORD are required');
    process.exit(2);
}

let passed = 0;
let failed = 0;

function check(name, ok, detail) {
    if (ok) {
        passed++;
        console.log(`  PASS  ${name}`);
        return;
    }
    failed++;
    console.log(`  FAIL  ${name}${detail === undefined ? '' : ` -> ${JSON.stringify(detail).slice(0, 240)}`}`);
}

async function api(method, path, { token, body } = {}) {
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await fetch(`${BASE}/api${path}`, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
    });
    const data = await res.json().catch(() => null);
    return { status: responseStatus(res), data };
}

function responseStatus(res) {
    return res.status;
}

async function main() {
    let res = await api('GET', '/health');
    check('health endpoint responds', res.status === 200 && res.data?.status === 'ok', res);

    res = await api('POST', '/auth/login', { body: { email: EMAIL, password: PASSWORD } });
    check(`login succeeds for ${EMAIL}`, res.status === 200 && !!res.data?.accessToken, res.status);
    if (res.status !== 200) return;

    const { accessToken, refreshToken, user } = res.data;
    const isAdmin = user.role === 'ADMIN';

    res = await api('GET', '/auth/me', { token: accessToken });
    check('/auth/me returns current user', res.status === 200 && res.data?.id === user.id, res.status);

    for (const ep of ['/projects', '/time-logs', '/notifications', '/settings']) {
        res = await api('GET', ep, { token: accessToken });
        check(`GET ${ep} succeeds`, res.status === 200, res.status);
    }

    if (isAdmin) {
        for (const ep of ['/users', '/clients', '/audits/six-month', '/audits/payout-ledger', '/timers/active', '/audit-logs?limit=5']) {
            res = await api('GET', ep, { token: accessToken });
            check(`Admin GET ${ep} succeeds`, res.status === 200, res.status);
        }
    } else {
        for (const ep of ['/users', '/clients', '/audits/six-month', '/timers/active', '/audit-logs']) {
            res = await api('GET', ep, { token: accessToken });
            check(`Employee blocked from ${ep}`, res.status === 403, res.status);
        }
    }

    res = await api('POST', '/auth/logout', { token: accessToken, body: { refreshToken } });
    check('logout succeeds', res.status === 200, res.status);

    console.log(`\nSMOKE RESULT: ${passed} passed, ${failed} failed\n`);
    process.exit(failed === 0 ? 0 : 1);
}

main().catch(err => {
    console.error(err);
    process.exit(1);
});
