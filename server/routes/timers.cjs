const express = require('express');
const crypto = require('crypto');
const db = require('../db.cjs');
const { authenticate, requireAdmin } = require('../middleware/auth.cjs');
const { writeAudit } = require('../services/audit.cjs');
const pmsService = require('../services/pmsService.cjs');

const router = express.Router();
router.use(authenticate);

const isAdmin = req => req.user.role === 'ADMIN';
const toIso = v => (v instanceof Date ? v.toISOString() : (v ?? null));
const toDateStr = v => {
    if (!v) return null;
    if (v instanceof Date) {
        const y = v.getFullYear();
        const m = String(v.getMonth() + 1).padStart(2, '0');
        const d = String(v.getDate()).padStart(2, '0');
        return `${y}-${m}-${d}`;
    }
    return String(v || '').slice(0, 10);
};
const round2 = n => Math.round((Number(n) || 0) * 100) / 100;

function targetUserId(req) {
    if (isAdmin(req) && req.body && req.body.userId) return req.body.userId;
    return req.user.id;
}

function elapsedMs(row) {
    let totalMs = Number(row.accumulated_ms || 0);
    if (row.status === 'RUNNING' && row.start_time) {
        totalMs += Math.max(0, Date.now() - new Date(row.start_time).getTime());
    }
    return Math.max(0, totalMs);
}

function presentTimer(row) {
    const ms = elapsedMs(row);
    const accMs = Number(row.accumulated_ms || 0);
    return {
        id: row.id,
        userId: row.user_id,
        userName: row.user_name || row.user_id,
        projectId: row.project_id || null,
        projectTitle: row.project_title || (row.project_id ? row.project_id : 'Other'),
        projectCode: row.project_code || '',
        changeRequestId: row.change_request_id || null,
        changeRequestTitle: row.change_request_title || null,
        taskCategoryId: row.task_category_id || null,
        taskCategoryName: row.task_category_name || null,
        workType: row.work_type,
        workCategory: row.work_category || (row.is_billable === false ? 'NON_BILLABLE' : 'BILLABLE'),
        isBillable: row.is_billable !== undefined ? Boolean(row.is_billable) : row.work_category !== 'NON_BILLABLE',
        status: row.status,
        date: toDateStr(row.logged_date),
        firstStartedAt: toIso(row.first_started_at),
        startTime: toIso(row.start_time),
        accumulatedMs: accMs,
        accumulatedSeconds: Math.round((accMs / 1000) * 1000) / 1000,
        elapsedMs: ms,
        elapsedSeconds: Math.floor(ms / 1000),
        notes: row.notes || '',
        serverTime: new Date().toISOString(),
    };
}

async function fetchTimerRowByUser(userId, client = db) {
    const { rows } = await client.query(
        `SELECT t.*, u.name AS user_name, p.title AS project_title, p.project_code, cr.title AS change_request_title, tc.name AS task_category_name
         FROM active_timers t
         JOIN users u ON u.id = t.user_id
         LEFT JOIN projects p ON p.id = t.project_id
         LEFT JOIN change_requests cr ON cr.id = t.change_request_id
         LEFT JOIN task_categories tc ON tc.id = t.task_category_id
         WHERE t.user_id = $1`,
        [userId]
    );
    return rows[0] || null;
}

// GET /api/timers/active/:userId
router.get('/active/:userId', async (req, res) => {
    if (!isAdmin(req) && req.params.userId !== req.user.id) {
        return res.status(403).json({ error: 'You can only view your own timer' });
    }
    const row = await fetchTimerRowByUser(req.params.userId);
    res.json(row ? presentTimer(row) : null);
});

// GET /api/timers/active — Admin live team tracking board
router.get('/active', requireAdmin, async (req, res) => {
    const { rows } = await db.query(
        `SELECT t.*, u.name AS user_name, p.title AS project_title, p.project_code, cr.title AS change_request_title, tc.name AS task_category_name
         FROM active_timers t
         JOIN users u ON u.id = t.user_id
         LEFT JOIN projects p ON p.id = t.project_id
         LEFT JOIN change_requests cr ON cr.id = t.change_request_id
         LEFT JOIN task_categories tc ON tc.id = t.task_category_id
         ORDER BY t.first_started_at DESC`
    );
    res.json(rows.map(presentTimer));
});

// POST /api/timers/start
router.post('/start', async (req, res) => {
    const userId = targetUserId(req);
    const { projectId: rawProjectId, workType: rawWorkType, workCategory: rawWorkCategory, isBillable: rawIsBillable, changeRequestId: rawCrId, taskCategoryId: rawTaskCatId, notes } = req.body || {};
    const trimmedProjectId = rawProjectId !== undefined && rawProjectId !== null ? String(rawProjectId).trim() : '';
    const projectId = (!trimmedProjectId || trimmedProjectId.toUpperCase() === 'OTHER') ? null : trimmedProjectId;
    const trimmedTaskCatId = rawTaskCatId !== undefined && rawTaskCatId !== null ? String(rawTaskCatId).trim() : '';
    const taskCategoryId = (!trimmedTaskCatId || trimmedTaskCatId.toUpperCase() === 'OTHER') ? null : trimmedTaskCatId;
    const workType = ['BASELINE', 'CHANGE_REQUEST', 'OTHER'].includes(rawWorkType)
        ? rawWorkType
        : (projectId ? 'BASELINE' : 'OTHER');
    const isBillable = rawWorkCategory
        ? String(rawWorkCategory).toUpperCase() !== 'NON_BILLABLE'
        : (rawIsBillable !== undefined ? Boolean(rawIsBillable) : true);
    const workCategory = isBillable ? 'BILLABLE' : 'NON_BILLABLE';
    const changeRequestId = workType === 'CHANGE_REQUEST' && rawCrId ? String(rawCrId) : null;

    if (!projectId && workType === 'CHANGE_REQUEST') {
        return res.status(400).json({ error: 'Change requests require an assigned project' });
    }

    const { rows: userRows } = await db.query('SELECT id, name FROM users WHERE id = $1', [userId]);
    if (userRows.length === 0) {
        return res.status(400).json({ error: 'Unknown user' });
    }
    const user = userRows[0];

    let projectTitle = 'Other';
    if (projectId) {
        const { rows: projRows } = await db.query('SELECT id, title FROM projects WHERE id = $1', [projectId]);
        if (projRows.length === 0) {
            return res.status(400).json({ error: 'Unknown projectId' });
        }
        projectTitle = projRows[0].title;

        if (!isAdmin(req)) {
            const access = await pmsService.getEmployeeProjectAccess(projectId, userId);
            if (!access.hasAccess) {
                return res.status(403).json({ error: 'You are not assigned to this project' });
            }
        }
    }

    if (workType === 'CHANGE_REQUEST') {
        if (!changeRequestId) {
            return res.status(400).json({ error: 'changeRequestId is required when tracking CHANGE_REQUEST work' });
        }
        const { rows: crRows } = await db.query('SELECT id FROM change_requests WHERE id = $1 AND project_id = $2', [changeRequestId, projectId]);
        if (crRows.length === 0) {
            return res.status(400).json({ error: 'Change request does not belong to this project' });
        }
    }

    if (taskCategoryId) {
        const { rows: catRows } = await db.query(
            'SELECT id, is_notes_required FROM task_categories WHERE id = $1',
            [taskCategoryId]
        );
        if (catRows.length === 0) {
            return res.status(400).json({ error: 'Unknown taskCategoryId' });
        }
        if (catRows[0].is_notes_required && !String(notes || '').trim()) {
            return res.status(400).json({ error: 'Notes are required for the selected task category' });
        }
    }

    const nowIso = new Date().toISOString();
    const today = nowIso.slice(0, 10);
    let finalizedLog = null;

    await db.withTransaction(async (client) => {
        const existing = await fetchTimerRowByUser(userId, client);
        if (existing) {
            const existingMs = elapsedMs(existing);
            await client.query('DELETE FROM active_timers WHERE user_id = $1', [userId]);
            if (existingMs >= 1000) {
                const logId = `tl_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
                const hours = round2(existingMs / 3600000) || 0.01;
                const existingBillable = existing.is_billable !== undefined ? Boolean(existing.is_billable) : existing.work_category !== 'NON_BILLABLE';
                const existingCategory = existing.work_category || (existingBillable ? 'BILLABLE' : 'NON_BILLABLE');
                await client.query(
                    `INSERT INTO time_logs (id, project_id, employee_id, change_request_id, task_category_id, work_type, work_category, is_billable, hours_logged, duration_ms, logged_date, notes, source, verification_mode, status, approved_by_name, approved_at)
                     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, 'TIMER', 'AUTO_VERIFIED', 'APPROVED', 'Auto-verified (Live)', NOW())`,
                    [logId, existing.project_id, userId, existing.change_request_id, existing.task_category_id || null, existing.work_type, existingCategory, existingBillable, hours, Math.round(existingMs), toDateStr(existing.logged_date), existing.notes || '']
                );
                finalizedLog = { id: logId, projectId: existing.project_id, taskCategoryId: existing.task_category_id || null, hoursLogged: hours, workType: existing.work_type, workCategory: existingCategory, isBillable: existingBillable };
            }
        }

        const timerId = `timer_${userId}_${Date.now()}`;
        await client.query(
            `INSERT INTO active_timers (id, user_id, project_id, change_request_id, task_category_id, work_type, work_category, is_billable, status, first_started_at, start_time, accumulated_ms, logged_date, notes)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'RUNNING', $9, $9, 0, $10, $11)`,
            [timerId, userId, projectId, changeRequestId, taskCategoryId, workType, workCategory, isBillable, nowIso, today, notes || '']
        );
    });

    const created = await fetchTimerRowByUser(userId);
    await writeAudit({
        req,
        module: 'TIME_LOGS',
        action: 'CREATE',
        target: { type: 'TIMER', id: created.id, name: `${user.name} · ${projectTitle} (${workType})` },
        summary: `Started ${workType} timer on ${projectTitle}`,
    });

    res.json({ ...presentTimer(created), finalizedLog });
});

// POST /api/timers/pause
router.post('/pause', async (req, res) => {
    const userId = targetUserId(req);
    const existing = await fetchTimerRowByUser(userId);
    if (!existing || existing.status !== 'RUNNING') {
        return res.status(404).json({ error: 'No running timer found' });
    }

    const accMs = Math.round(elapsedMs(existing));
    await db.query(
        "UPDATE active_timers SET accumulated_ms = $2, start_time = NULL, status = 'PAUSED' WHERE user_id = $1",
        [userId, accMs]
    );
    const updated = await fetchTimerRowByUser(userId);
    res.json(presentTimer(updated));
});

// POST /api/timers/resume
router.post('/resume', async (req, res) => {
    const userId = targetUserId(req);
    const existing = await fetchTimerRowByUser(userId);
    if (!existing || existing.status !== 'PAUSED') {
        return res.status(404).json({ error: 'No paused timer found' });
    }

    if (taskCategoryId) {
        const { rows: catRows } = await db.query(
            'SELECT id, is_notes_required FROM task_categories WHERE id = $1',
            [taskCategoryId]
        );
        if (catRows.length === 0) {
            return res.status(400).json({ error: 'Unknown taskCategoryId' });
        }
        if (catRows[0].is_notes_required && !String(notes || '').trim()) {
            return res.status(400).json({ error: 'Notes are required for the selected task category' });
        }
    }

    const nowIso = new Date().toISOString();
    await db.query(
        "UPDATE active_timers SET start_time = $2, status = 'RUNNING' WHERE user_id = $1",
        [userId, nowIso]
    );
    const updated = await fetchTimerRowByUser(userId);
    res.json(presentTimer(updated));
});

// POST /api/timers/stop
router.post('/stop', async (req, res) => {
    const userId = targetUserId(req);
    const existing = await fetchTimerRowByUser(userId);
    if (!existing) {
        return res.status(404).json({ error: 'No active timer found' });
    }

    const totalMs = Math.round(elapsedMs(existing));
    if (totalMs < 1000) {
        await db.query('DELETE FROM active_timers WHERE user_id = $1', [userId]);
        return res.json({ discarded: true, elapsedMs: totalMs });
    }

    const notes = req.body && req.body.notes !== undefined ? String(req.body.notes) : (existing.notes || '');
    const hoursLogged = Math.max(0.01, round2(totalMs / 3600000));
    const logId = `tl_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;

    await db.withTransaction(async (client) => {
        const existingBillable = existing.is_billable !== undefined ? Boolean(existing.is_billable) : existing.work_category !== 'NON_BILLABLE';
        const existingCategory = existing.work_category || (existingBillable ? 'BILLABLE' : 'NON_BILLABLE');
        await client.query(
            `INSERT INTO time_logs (id, project_id, employee_id, change_request_id, task_category_id, work_type, work_category, is_billable, hours_logged, duration_ms, logged_date, notes, source, verification_mode, status, approved_by_name, approved_at)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, 'TIMER', 'AUTO_VERIFIED', 'APPROVED', 'Auto-verified (Live)', NOW())`,
            [logId, existing.project_id, userId, existing.change_request_id, existing.task_category_id || null, existing.work_type, existingCategory, existingBillable, hoursLogged, totalMs, toDateStr(existing.logged_date), notes]
        );
        await client.query('DELETE FROM active_timers WHERE user_id = $1', [userId]);
    });

    const createdLogs = await pmsService.listTimeLogs({ id: logId });
    const log = createdLogs[0];

    await writeAudit({
        req,
        module: 'TIME_LOGS',
        action: 'CREATE',
        target: { type: 'TIME_LOG', id: log.id, name: `${log.projectTitle} · ${log.workType}` },
        summary: `Stopped timer and logged ${log.hoursLogged} h (${log.workType}) on ${log.projectTitle}`,
    });

    res.json(log);
});

module.exports = router;
