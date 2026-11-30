const express = require('express');
const { authenticate, requireAdmin } = require('../middleware/auth.cjs');
const { writeAudit } = require('../services/audit.cjs');
const { evaluateProjectThresholds } = require('../services/projectAlerts.cjs');
const router = express.Router();

router.use(authenticate);
const db = require('../db.cjs');

const isAdmin = req => req.user.role === 'ADMIN';

function targetUserId(req) {
    if (isAdmin(req) && req.body && req.body.userId) return req.body.userId;
    return req.user.id;
}

const round3 = n => Math.round(n * 1000) / 1000;

function accumulatedMs(timer) {
    if (typeof timer.accumulatedMs === 'number') return timer.accumulatedMs;
    if (typeof timer.accumulatedSeconds === 'number') return timer.accumulatedSeconds * 1000;
    return 0;
}

function elapsedMs(timer) {
    let totalMs = accumulatedMs(timer);
    if (timer.status === 'RUNNING' && timer.startTime) {
        totalMs += Math.max(0, Date.now() - new Date(timer.startTime).getTime());
    }
    return Math.max(0, totalMs);
}

function present(timer) {
    const ms = elapsedMs(timer);
    return {
        ...timer,
        accumulatedMs: accumulatedMs(timer),
        accumulatedSeconds: round3(accumulatedMs(timer) / 1000),
        elapsedMs: ms,
        elapsedSeconds: Math.floor(ms / 1000),
        durationMinutes: round3(ms / 60000),
        serverTime: new Date().toISOString(),
    };
}

function projectName(projectId) {
    const project = (db.data.projects || []).find(p => p.id === projectId);
    return project ? project.name : projectId;
}

function buildEntryFromTimer(timer, totalMs, endIso) {
    return {
        id: `entry_${Date.now()}_${Math.random().toString(36).slice(2, 11)}`,
        userId: timer.userId,
        projectId: timer.projectId,
        categoryId: timer.categoryId,
        date: timer.date,
        startTime: timer.firstStartedAt || timer.startTime || endIso,
        endTime: endIso,
        durationMs: Math.round(totalMs),
        durationSeconds: round3(totalMs / 1000),
        durationMinutes: round3(totalMs / 60000),
        description: '',
        status: 'DRAFT',
        isBillable: true,
        source: 'TIMER',
        createdAt: endIso,
        updatedAt: endIso,
    };
}

// Get active timer for a specific user
router.get('/active/:userId', (req, res) => {
    if (!isAdmin(req) && req.params.userId !== req.user.id) {
        return res.status(403).json({ error: 'You can only view your own timer' });
    }
    const timer = db.data.activeTimers.find(t => t.userId === req.params.userId);
    res.json(timer ? present(timer) : null);
});

// Get all active timers (admin live view)
router.get('/active', requireAdmin, (req, res) => {
    res.json(db.data.activeTimers.map(present));
});

// Start a new timer
router.post('/start', (req, res) => {
    const userId = targetUserId(req);
    if (!db.users.findById(userId)) {
        return res.status(400).json({ error: 'Unknown user' });
    }

    const { projectId, categoryId } = req.body;
    if (!projectId || !categoryId) {
        return res.status(400).json({ error: 'projectId and categoryId are required' });
    }
    if (!(db.data.projects || []).some(p => p.id === projectId)) {
        return res.status(400).json({ error: 'Unknown projectId' });
    }
    if (!(db.data.taskCategories || []).some(c => c.id === categoryId)) {
        return res.status(400).json({ error: 'Unknown categoryId' });
    }

    const user = db.users.findById(userId);
    const nowIso = new Date().toISOString();

    // Never silently drop time: finalize any existing timer into a real entry first.
    const existingIndex = db.data.activeTimers.findIndex(t => t.userId === userId);
    let finalized = null;
    if (existingIndex !== -1) {
        const existing = db.data.activeTimers[existingIndex];
        const existingMs = elapsedMs(existing);
        db.data.activeTimers.splice(existingIndex, 1);
        if (existingMs >= 1000) {
            finalized = buildEntryFromTimer(existing, existingMs, nowIso);
            db.data.entries.push(finalized);
            writeAudit({
                req,
                module: 'TIMESHEET',
                action: 'CREATE',
                target: { type: 'TIME_ENTRY', id: finalized.id, name: `${projectName(finalized.projectId)} · ${finalized.date}` },
                summary: `Finalized open timer: logged ${round3(existingMs / 60000)} minutes on ${projectName(finalized.projectId)}`,
            });
        }
    }

    const newTimer = {
        id: `timer_${userId}_${Date.now()}`,
        userId,
        userName: user ? user.name : userId,
        projectId,
        categoryId,
        firstStartedAt: nowIso,
        startTime: nowIso,
        accumulatedMs: 0,
        accumulatedSeconds: 0,
        status: 'RUNNING',
        date: nowIso.split('T')[0],
    };

    db.data.activeTimers.push(newTimer);
    db.save();

    if (finalized) {
        evaluateProjectThresholds(finalized.projectId, { req });
    }

    writeAudit({
        req,
        module: 'TIMESHEET',
        action: 'CREATE',
        target: { type: 'TIMER', id: newTimer.id, name: `${user ? user.name : userId} · ${projectName(projectId)}` },
        summary: `Started timer on ${projectName(projectId)}`,
    });

    res.json({ ...present(newTimer), finalizedEntry: finalized });
});

// Pause timer
router.post('/pause', (req, res) => {
    const userId = targetUserId(req);
    const timer = db.data.activeTimers.find(t => t.userId === userId);

    if (!timer || timer.status !== 'RUNNING') {
        return res.status(404).json({ error: 'No running timer found' });
    }

    timer.accumulatedMs = elapsedMs(timer);
    timer.accumulatedSeconds = round3(timer.accumulatedMs / 1000);
    timer.startTime = null;
    timer.status = 'PAUSED';
    db.save();

    res.json(present(timer));
});

// Resume timer
router.post('/resume', (req, res) => {
    const userId = targetUserId(req);
    const timer = db.data.activeTimers.find(t => t.userId === userId);

    if (!timer || timer.status !== 'PAUSED') {
        return res.status(404).json({ error: 'No paused timer found' });
    }

    if (!timer.firstStartedAt) timer.firstStartedAt = timer.startTime || new Date().toISOString();
    timer.startTime = new Date().toISOString();
    timer.status = 'RUNNING';
    db.save();

    res.json(present(timer));
});

// Stop timer and create time entry
router.post('/stop', (req, res) => {
    const userId = targetUserId(req);
    const notes = req.body.notes;
    const timerIndex = db.data.activeTimers.findIndex(t => t.userId === userId);

    if (timerIndex === -1) {
        return res.status(404).json({ error: 'No active timer found' });
    }

    const timer = db.data.activeTimers[timerIndex];
    const totalMs = elapsedMs(timer);
    const now = new Date().toISOString();

    if (totalMs < 1000) {
        // Less than a second of tracked time — discard the empty timer instead of logging noise.
        db.data.activeTimers.splice(timerIndex, 1);
        db.save();
        return res.json({ discarded: true, elapsedMs: totalMs });
    }

    const entry = buildEntryFromTimer(timer, totalMs, now);
    entry.description = notes || '';

    db.data.entries.push(entry);
    db.data.activeTimers.splice(timerIndex, 1);
    db.save();

    evaluateProjectThresholds(entry.projectId, { req });

    writeAudit({
        req,
        module: 'TIMESHEET',
        action: 'CREATE',
        target: { type: 'TIME_ENTRY', id: entry.id, name: `${projectName(entry.projectId)} · ${entry.date}` },
        summary: `Stopped timer and logged ${entry.durationMinutes} minutes on ${projectName(entry.projectId)}`,
    });

    res.json(entry);
});

module.exports = router;
