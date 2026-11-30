const express = require('express');
const { authenticate, requireAdmin } = require('../middleware/auth.cjs');
const { writeAudit } = require('../services/audit.cjs');
const { evaluateProjectThresholds } = require('../services/projectAlerts.cjs');
const router = express.Router();

router.use(authenticate);
const db = require('../db.cjs');

const ENTRY_STATUSES = ['DRAFT', 'SUBMITTED', 'APPROVED', 'REJECTED', 'LOCKED'];
const EMPLOYEE_SETTABLE = ['DRAFT', 'SUBMITTED'];
const DURATION_FIELDS = ['durationMs', 'durationSeconds', 'durationMinutes'];

const isAdmin = req => req.user.role === 'ADMIN';

const round3 = n => Math.round(n * 1000) / 1000;

function validDate(value) {
    return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(new Date(`${value}T00:00:00Z`).getTime());
}

// Durations are stored at millisecond precision. Any unit supplied is converted, never floored.
function parseDuration(body) {
    if (body.durationMs !== undefined && body.durationMs !== null && body.durationMs !== '') {
        const ms = Number(body.durationMs);
        if (!Number.isFinite(ms) || ms < 0 || ms > 86400000) return { error: 'durationMs must be between 0 and 86400000' };
        return { ms };
    }
    if (body.durationSeconds !== undefined && body.durationSeconds !== null && body.durationSeconds !== '') {
        const seconds = Number(body.durationSeconds);
        if (!Number.isFinite(seconds) || seconds < 0 || seconds > 86400) return { error: 'durationSeconds must be between 0 and 86400' };
        return { ms: seconds * 1000 };
    }
    if (body.durationMinutes !== undefined && body.durationMinutes !== null && body.durationMinutes !== '') {
        const minutes = Number(body.durationMinutes);
        if (!Number.isFinite(minutes) || minutes < 0 || minutes > 1440) return { error: 'durationMinutes must be between 0 and 1440' };
        return { ms: minutes * 60000 };
    }
    return { ms: null };
}

function applyDuration(target, ms) {
    target.durationMs = Math.round(ms);
    target.durationSeconds = round3(ms / 1000);
    target.durationMinutes = round3(ms / 60000);
}

function validateEntryFields(body) {
    if (body.date !== undefined && !validDate(body.date)) return 'date must be YYYY-MM-DD';
    return parseDuration(body).error || null;
}

function resolveProjectName(projectId) {
    const project = (db.data.projects || []).find(p => p.id === projectId);
    return project ? project.name : projectId;
}

// GET /api/entries — admins see everything, employees only their own
router.get('/', (req, res) => {
    let entries = db.data.entries || [];
    const requestedUserId = req.query.userId;

    if (!isAdmin(req)) {
        if (requestedUserId && requestedUserId !== req.user.id) {
            return res.status(403).json({ error: 'You can only view your own entries' });
        }
        entries = entries.filter(e => e.userId === req.user.id);
    } else if (requestedUserId) {
        entries = entries.filter(e => e.userId === requestedUserId);
    }

    if (req.query.date) entries = entries.filter(e => e.date === req.query.date);
    if (req.query.projectId) entries = entries.filter(e => e.projectId === req.query.projectId);

    res.json(entries);
});

// POST /api/entries
router.post('/', (req, res) => {
    const body = req.body || {};
    const validationError = validateEntryFields(body);
    if (validationError) return res.status(400).json({ error: validationError });

    if (!body.projectId || !body.categoryId || !body.date) {
        return res.status(400).json({ error: 'projectId, categoryId and date are required' });
    }
    if (!(db.data.projects || []).some(p => p.id === body.projectId)) {
        return res.status(400).json({ error: 'Unknown projectId' });
    }
    if (!(db.data.taskCategories || []).some(c => c.id === body.categoryId)) {
        return res.status(400).json({ error: 'Unknown categoryId' });
    }

    const userId = isAdmin(req) ? (body.userId || req.user.id) : req.user.id;
    if (isAdmin(req) && !db.users.findById(userId)) {
        return res.status(400).json({ error: 'Unknown userId' });
    }

    let status = body.status || 'DRAFT';
    if (!ENTRY_STATUSES.includes(status)) {
        return res.status(400).json({ error: 'Invalid status' });
    }
    if (!isAdmin(req) && !EMPLOYEE_SETTABLE.includes(status)) {
        return res.status(403).json({ error: 'Employees cannot set that entry status' });
    }

    const now = new Date().toISOString();
    const entry = {
        id: `entry_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
        userId,
        projectId: body.projectId,
        categoryId: body.categoryId,
        taskId: body.taskId,
        date: body.date,
        startTime: body.startTime || null,
        endTime: body.endTime || null,
        durationMs: 0,
        durationSeconds: 0,
        durationMinutes: 0,
        description: body.description || '',
        isBillable: body.isBillable !== undefined ? !!body.isBillable : true,
        status,
        submittedAt: status === 'SUBMITTED' ? now : undefined,
        createdAt: now,
        updatedAt: now,
    };
    applyDuration(entry, parseDuration(body).ms ?? 0);

    if (isAdmin(req) && (status === 'APPROVED' || status === 'REJECTED')) {
        const admin = db.users.findById(req.user.id);
        entry.approvedBy = admin ? admin.name : req.user.email;
        entry.approvedById = req.user.id;
        entry.approvedAt = now;
    }
    if (isAdmin(req) && status === 'LOCKED') {
        entry.lockedAt = now;
    }

    if (!db.data.entries) db.data.entries = [];
    db.data.entries.push(entry);
    db.save();

    evaluateProjectThresholds(entry.projectId, { req });

    writeAudit({
        req,
        module: 'TIMESHEET',
        action: status === 'SUBMITTED' ? 'SUBMIT' : 'CREATE',
        target: { type: 'TIME_ENTRY', id: entry.id, name: `${resolveProjectName(entry.projectId)} · ${entry.date}` },
        summary: `Logged ${entry.durationMinutes} minutes on ${resolveProjectName(entry.projectId)} for ${entry.date}`,
    });

    res.status(201).json(entry);
});

// POST /api/entries/lock — lock approved entries in a date range (admin only)
router.post('/lock', requireAdmin, (req, res) => {
    const { dateFrom, dateTo } = req.body || {};
    let from = dateFrom;
    let to = dateTo;

    if (!validDate(from) || !validDate(to) || from > to) {
        const now = new Date();
        const offset = (now.getUTCDay() + 6) % 7; // Monday = 0
        const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - offset));
        const end = new Date(start.getTime() + 6 * 86400000);
        from = start.toISOString().slice(0, 10);
        to = end.toISOString().slice(0, 10);
    }

    const now = new Date().toISOString();
    let locked = 0;
    let skipped = 0;
    (db.data.entries || []).forEach(entry => {
        if (!entry.date || entry.date < from || entry.date > to) return;
        if (entry.status === 'APPROVED') {
            entry.status = 'LOCKED';
            entry.lockedAt = now;
            entry.updatedAt = now;
            locked += 1;
        } else if (entry.status !== 'LOCKED') {
            skipped += 1;
        }
    });

    if (locked > 0) db.save();

    writeAudit({
        req,
        module: 'TIMESHEET',
        action: 'LOCK',
        severity: 'WARNING',
        target: { type: 'TIMESHEET_PERIOD', id: `${from}_${to}`, name: `${from} – ${to}` },
        summary: `Locked ${locked} approved time ${locked === 1 ? 'entry' : 'entries'} (${from} – ${to})`,
    });

    res.json({ locked, skipped, dateFrom: from, dateTo: to });
});

// PUT /api/entries/:id
router.put('/:id', (req, res) => {
    const entry = (db.data.entries || []).find(e => e.id === req.params.id);
    if (!entry) return res.status(404).json({ error: 'Entry not found' });

    const body = req.body || {};
    const validationError = validateEntryFields(body);
    if (validationError) return res.status(400).json({ error: validationError });

    if (!isAdmin(req)) {
        if (entry.userId !== req.user.id) {
            return res.status(403).json({ error: 'You can only edit your own entries' });
        }
        if (entry.status === 'APPROVED' || entry.status === 'LOCKED') {
            return res.status(403).json({ error: 'This entry is locked and cannot be edited' });
        }
    }

    if (body.status !== undefined && !ENTRY_STATUSES.includes(body.status)) {
        return res.status(400).json({ error: 'Invalid status' });
    }
    if (!isAdmin(req) && body.status !== undefined && !EMPLOYEE_SETTABLE.includes(body.status)) {
        return res.status(403).json({ error: 'Employees cannot set that entry status' });
    }

    const changes = [];
    const allowed = ['projectId', 'categoryId', 'taskId', 'date', 'startTime', 'endTime', 'description', 'isBillable', 'status'];
    const previousProjectId = entry.projectId;
    allowed.forEach(field => {
        if (body[field] === undefined) return;
        let value = body[field];
        if (field === 'isBillable') value = !!value;
        if (entry[field] === value) return;
        changes.push({ field, oldValue: entry[field] ?? null, newValue: value ?? null });
        entry[field] = value;
    });

    if (DURATION_FIELDS.some(f => body[f] !== undefined)) {
        const { ms } = parseDuration(body);
        if (ms !== null && Math.round(ms) !== entry.durationMs) {
            changes.push({ field: 'durationMinutes', oldValue: entry.durationMinutes ?? null, newValue: round3(ms / 60000) });
            applyDuration(entry, ms);
        }
    }

    if (isAdmin(req) && body.userId && body.userId !== entry.userId) {
        if (!db.users.findById(body.userId)) return res.status(400).json({ error: 'Unknown userId' });
        changes.push({ field: 'userId', oldValue: entry.userId, newValue: body.userId });
        entry.userId = body.userId;
    }

    const now = new Date().toISOString();
    entry.updatedAt = now;

    if (body.status === 'SUBMITTED' && !entry.submittedAt) entry.submittedAt = now;
    if (isAdmin(req) && (body.status === 'APPROVED' || body.status === 'REJECTED')) {
        const admin = db.users.findById(req.user.id);
        entry.approvedBy = admin ? admin.name : req.user.email;
        entry.approvedById = req.user.id;
        entry.approvedAt = now;
    }
    if (isAdmin(req) && body.status === 'LOCKED') {
        entry.lockedAt = now;
    }

    db.save();

    evaluateProjectThresholds(entry.projectId, { req });
    if (previousProjectId !== entry.projectId) {
        evaluateProjectThresholds(previousProjectId, { req });
    }

    const action =
        body.status === 'APPROVED' ? 'APPROVE' :
        body.status === 'REJECTED' ? 'REJECT' :
        body.status === 'SUBMITTED' ? 'SUBMIT' :
        body.status === 'LOCKED' ? 'LOCK' : 'UPDATE';

    writeAudit({
        req,
        module: 'TIMESHEET',
        action,
        target: { type: 'TIME_ENTRY', id: entry.id, name: `${resolveProjectName(entry.projectId)} · ${entry.date}` },
        summary: `${action === 'UPDATE' ? 'Updated' : action.charAt(0) + action.slice(1).toLowerCase()} time entry for ${entry.date}`,
        changes: changes.length ? changes : undefined,
    });

    res.json(entry);
});

// DELETE /api/entries/:id
router.delete('/:id', (req, res) => {
    const entry = (db.data.entries || []).find(e => e.id === req.params.id);
    if (!entry) return res.status(404).json({ error: 'Entry not found' });

    if (!isAdmin(req)) {
        if (entry.userId !== req.user.id) {
            return res.status(403).json({ error: 'You can only delete your own entries' });
        }
        if (entry.status === 'APPROVED' || entry.status === 'LOCKED') {
            return res.status(403).json({ error: 'This entry is locked and cannot be deleted' });
        }
    }

    db.data.entries = db.data.entries.filter(e => e.id !== entry.id);
    db.save();

    evaluateProjectThresholds(entry.projectId, { req });

    writeAudit({
        req,
        module: 'TIMESHEET',
        action: 'DELETE',
        severity: 'WARNING',
        target: { type: 'TIME_ENTRY', id: entry.id, name: `${resolveProjectName(entry.projectId)} · ${entry.date}` },
        summary: `Deleted ${entry.durationMinutes} minute entry for ${entry.date}`,
    });

    res.json({ success: true });
});

module.exports = router;
