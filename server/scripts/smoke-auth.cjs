#!/usr/bin/env node
// Read-only authenticated smoke test against a running server.
// Only login/refresh/logout mutate state (audit + token rows); business data is
// never created, updated, or deleted. Credentials come from the environment.
//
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
    let rendered = '';
    if (detail !== undefined) {
        try {
            rendered = JSON.stringify(detail);
        } catch {
            rendered = String(detail);
        }
        if (rendered.length > 240) rendered = `${rendered.slice(0, 240)}…`;
    }
    console.log(`  FAIL  ${name}${rendered ? `  -> ${rendered}` : ''}`);
}

function section(title) {
    console.log(`\n${title}`);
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
    return { status: res.status, data };
}

const isArray = (value) => Array.isArray(value);
const isObject = (value) => !!value && typeof value === 'object' && !Array.isArray(value);

async function main() {
    section(`Target ${BASE}`);
    let res = await api('GET', '/health');
    check('health endpoint responds', res.status === 200 && res.data?.status === 'ok', res);

    res = await api('POST', '/auth/login', { body: { email: EMAIL, password: PASSWORD } });
    const loginOk = res.status === 200 && !!res.data?.accessToken && !!res.data?.refreshToken;
    check(`login succeeds for ${EMAIL}`, loginOk, res.status);
    if (!loginOk) {
        check('login payload carries user + role', false, res.data?.error);
        return;
    }

    const { accessToken, refreshToken, user } = res.data;
    check('login payload exposes role and hides password hash',
        (user?.role === 'ADMIN' || user?.role === 'EMPLOYEE') && !('password_hash' in user), user?.role);
    const isAdmin = user.role === 'ADMIN';

    section('Session');
    res = await api('GET', '/auth/me', { token: accessToken });
    check('/auth/me returns the signed-in user', res.status === 200 && res.data?.id === user.id, res.status);

    section('Shared modules');
    for (const [path, label] of [['/projects', 'projects'], ['/entries', 'entries'], ['/categories', 'categories'],
        ['/notifications', 'notifications'], ['/availability', 'availability']]) {
        res = await api('GET', path, { token: accessToken });
        check(`GET ${path} returns ${label}`, res.status === 200 && isArray(res.data), res);
    }
    res = await api('GET', '/settings', { token: accessToken });
    check('GET /settings returns a config object', res.status === 200 && isObject(res.data), res.status);
    res = await api('GET', `/timers/active/${encodeURIComponent(user.id)}`, { token: accessToken });
    check('GET own active timer succeeds', res.status === 200 && (res.data === null || isObject(res.data)), res);

    if (isAdmin) {
        section('Admin modules');
        for (const [path, label] of [['/users', 'users'], ['/users/directory', 'directory'], ['/clients', 'clients'],
            ['/approvals', 'approvals'], ['/payroll/rates', 'payroll rates'], ['/payroll/runs', 'payroll runs'],
            ['/invoices', 'invoices'], ['/audit-logs?limit=5', 'audit logs'], ['/timers/active', 'live timers']]) {
            res = await api('GET', path, { token: accessToken });
            check(`GET ${path} returns ${label}`, res.status === 200 && isArray(res.data), res.status);
        }
    } else {
        section('Employee RBAC');
        res = await api('GET', '/users/directory', { token: accessToken });
        check('GET /users/directory stays available to employees', res.status === 200 && isArray(res.data), res.status);
        for (const path of ['/users', '/clients', '/approvals', '/payroll/rates', '/invoices', '/audit-logs?limit=5', '/timers/active']) {
            res = await api('GET', path, { token: accessToken });
            check(`GET ${path} is denied for employees`, res.status === 403, res.status);
        }
    }

    section('Token handling');
    res = await api('GET', '/entries', { token: 'not-a-real-token' });
    check('a forged bearer token is rejected', res.status === 401, res.status);

    res = await api('POST', '/auth/refresh-token', { body: { refreshToken } });
    const rotated = res.data?.refreshToken;
    check('refresh issues a new access token', res.status === 200 && !!res.data?.accessToken, res.status);
    check('refresh rotates the refresh token', !!rotated && rotated !== refreshToken, rotated ? 'rotated' : 'missing');

    res = await api('POST', '/auth/refresh-token', { body: { refreshToken } });
    check('a spent refresh token cannot be replayed', res.status === 401, res.status);

    res = await api('POST', '/auth/refresh-token', { body: { refreshToken: rotated } });
    const finalAccess = res.data?.accessToken;
    const finalRefresh = res.data?.refreshToken;
    check('the rotated refresh token is accepted', res.status === 200 && !!finalAccess, res.status);

    res = await api('POST', '/auth/logout', { token: finalAccess, body: { refreshToken: finalRefresh } });
    check('logout succeeds', res.status === 200, res.status);

    if (finalRefresh) {
        res = await api('POST', '/auth/refresh-token', { body: { refreshToken: finalRefresh } });
        check('logout revokes the refresh token', res.status === 401, res.status);
    }
}

main()
    .catch((err) => {
        failed++;
        console.log(`  FAIL  unexpected error -> ${err.message}`);
    })
    .finally(() => {
        console.log(`\n${'='.repeat(60)}`);
        console.log(`  SMOKE RESULT: ${passed} passed, ${failed} failed`);
        console.log('='.repeat(60));
        process.exit(failed === 0 ? 0 : 1);
    });
