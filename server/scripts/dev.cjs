#!/usr/bin/env node
/*
 * Starts both the Express API server and Vite frontend dev server in one command,
 * and cleans up both child processes on exit or Ctrl+C.
 */
const path = require('path');
const { spawn } = require('child_process');

const ROOT = path.join(__dirname, '..', '..');
const PORT = parseInt(process.env.PORT || '5174', 10);
const VITE_BIN = path.join(ROOT, 'node_modules', '.bin', process.platform === 'win32' ? 'vite.cmd' : 'vite');

let apiProc = null;
let viteProc = null;
let shuttingDown = false;

function stopAll(code = 0) {
    if (shuttingDown) return;
    shuttingDown = true;

    for (const child of [viteProc, apiProc]) {
        if (child && child.exitCode === null) {
            try {
                child.kill('SIGTERM');
            } catch {
                // ignore
            }
        }
    }

    setTimeout(() => {
        for (const child of [viteProc, apiProc]) {
            if (child && child.exitCode === null) {
                try {
                    child.kill('SIGKILL');
                } catch {
                    // ignore
                }
            }
        }
        process.exit(code);
    }, 3000).unref();

    Promise.all(
        [viteProc, apiProc]
            .filter(Boolean)
            .map(c => (c.exitCode !== null ? Promise.resolve() : new Promise(r => c.once('exit', r))))
    ).then(() => process.exit(code));
}

async function waitForApi() {
    for (let i = 0; i < 60; i += 1) {
        if (apiProc.exitCode !== null) {
            throw new Error(`API server exited early with code ${apiProc.exitCode}`);
        }
        try {
            const res = await fetch(`http://127.0.0.1:${PORT}/api/health`, { signal: AbortSignal.timeout(1000) });
            if (res.ok) return;
        } catch {
            // still starting
        }
        await new Promise(r => setTimeout(r, 200));
    }
    throw new Error('Timed out waiting for API server /api/health');
}

async function main() {
    apiProc = spawn(process.execPath, ['server/server.cjs'], {
        cwd: ROOT,
        stdio: 'inherit',
        env: process.env,
    });
    apiProc.on('exit', code => {
        if (!shuttingDown) {
            console.error(`\n[dev] API server stopped (code ${code}). Shutting down...`);
            stopAll(code || 1);
        }
    });

    await waitForApi();

    viteProc = spawn(VITE_BIN, [], {
        cwd: ROOT,
        stdio: 'inherit',
        env: process.env,
        shell: process.platform === 'win32',
    });
    viteProc.on('exit', code => {
        if (!shuttingDown) {
            console.error(`\n[dev] Vite server stopped (code ${code}). Shutting down...`);
            stopAll(code || 1);
        }
    });
}

process.on('SIGINT', () => stopAll(0));
process.on('SIGTERM', () => stopAll(0));

main().catch(err => {
    console.error('[dev] Failed to start:', err.message);
    stopAll(1);
});
