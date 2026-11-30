const express = require('express');
const crypto = require('crypto');
const { authenticate, requireAdmin } = require('../middleware/auth.cjs');
const { writeAudit } = require('../services/audit.cjs');
const router = express.Router();

router.use(authenticate);
router.use(requireAdmin);
const db = require('../db.cjs');

const DAY_MS = 24 * 60 * 60 * 1000;

function startOfWeekUTC(dateStr) {
    const d = new Date(`${dateStr}T00:00:00Z`);
    if (Number.isNaN(d.getTime())) return dateStr;
    const offset = (d.getUTCDay() + 6) % 7; // Monday = 0
    d.setUTCDate(d.getUTCDate() - offset);
    return d.toISOString().slice(0, 10);
}

function addDays(dateStr, days) {
    const d = new Date(`${dateStr}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + days);
    return d.toISOString().slice(0, 10);
}

function fmtDate(dateStr) {
    const d = new Date(`${dateStr}T00:00:00Z`);
    if (Number.isNaN(d.getTime())) return dateStr;
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
}

function fmtRange(weekStart) {
    const weekEnd = addDays(weekStart, 6);
    const year = weekEnd.slice(0, 4);
    return `${fmtDate(weekStart)} – ${fmtDate(weekEnd)}, ${year}`;
}

const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

// Exact length of an entry in seconds — no flooring to whole minutes.
function entrySeconds(entry) {
    if (typeof entry.durationMs === 'number') return entry.durationMs / 1000;
    if (typeof entry.durationSeconds === 'number') return entry.durationSeconds;
    if (typeof entry.durationMinutes === 'number') return entry.durationMinutes * 60;
    return 0;
}

function encodeIdPart(value) {
    return String(value).replace(/[^A-Za-z0-9-]/g, ch => `~${ch.charCodeAt(0).toString(16).padStart(2, '0')}`);
}

function decodeIdPart(value) {
    return String(value).replace(/~([0-9a-f]{2})/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
}

function initialsOf(name) {
    return String(name || '?')
        .split(/\s+/)
        .filter(Boolean)
        .map(w => w[0])
        .join('')
        .toUpperCase()
        .slice(0, 2);
}

function effectiveCostRate(userId) {
    const stored = (db.data.employeeRates || []).find(r => r.employeeId === userId);
    if (stored && typeof stored.hourlyRate === 'number') return stored.hourlyRate;
    const user = db.users.findById(userId);
    return user && typeof user.hourly_cost_rate === 'number' ? user.hourly_cost_rate : 0;
}

function billableRateFor(project, userId) {
    if (!project) return 0;
    if (typeof project.globalRate === 'number' && project.globalRate > 0) return project.globalRate;
    const member = (project.teamMembers || []).find(m => m.userId === userId);
    return member && typeof member.billableRate === 'number' ? member.billableRate : 0;
}

function resolveStatus(entries) {
    const statuses = entries.map(e => e.status);
    if (statuses.every(s => s === 'APPROVED' || s === 'LOCKED')) return 'APPROVED';
    if (statuses.some(s => s === 'SUBMITTED')) {
        const submittedMs = Math.max(...entries.map(e => {
            const stamp = e.submittedAt || e.updatedAt || `${e.date}T23:59:59Z`;
            return new Date(stamp).getTime();
        }));
        const ageDays = (Date.now() - submittedMs) / DAY_MS;
        if (ageDays >= 3) return 'OVERDUE';
        if (ageDays >= 1) return 'PENDING';
        return 'SUBMITTED';
    }
    if (statuses.some(s => s === 'REJECTED')) return 'REJECTED';
    return 'PENDING';
}

function buildApproval(userId, weekStart, entries) {
    const user = db.users.findById(userId);
    const userEntries = entries
        .filter(e => e.userId === userId && startOfWeekUTC(e.date) === weekStart)
        .sort((a, b) => a.date.localeCompare(b.date));
    if (userEntries.length === 0) return null;

    const counted = userEntries.filter(e => e.status !== 'DRAFT');
    if (counted.length === 0) return null;

    const totalSeconds = counted.reduce((s, e) => s + entrySeconds(e), 0);
    const billableSeconds = counted.filter(e => e.isBillable).reduce((s, e) => s + entrySeconds(e), 0);
    const nonBillableSeconds = totalSeconds - billableSeconds;

    const projectIds = [...new Set(counted.map(e => e.projectId).filter(Boolean))];
    const projectNames = projectIds.map(id => {
        const p = (db.data.projects || []).find(x => x.id === id);
        return p ? p.name : id;
    });

    const costRate = effectiveCostRate(userId);
    let totalCost = 0;
    let billableValue = 0;
    const detailEntries = counted.map(e => {
        const project = (db.data.projects || []).find(x => x.id === e.projectId);
        const category = (db.data.taskCategories || []).find(x => x.id === e.categoryId);
        const seconds = entrySeconds(e);
        const hours = seconds / 3600;
        const rate = billableRateFor(project, userId);
        totalCost += hours * costRate;
        if (e.isBillable) billableValue += hours * rate;
        return {
            id: e.id,
            date: e.date,
            projectId: e.projectId,
            projectName: project ? project.name : e.projectId,
            categoryId: e.categoryId,
            categoryName: category ? category.name : e.categoryId,
            durationMs: typeof e.durationMs === 'number' ? e.durationMs : Math.round(seconds * 1000),
            durationSeconds: round2(seconds),
            durationMinutes: round2(seconds / 60),
            isBillable: !!e.isBillable,
            status: e.status,
            description: e.description || '',
            startTime: e.startTime || null,
            endTime: e.endTime || null,
        };
    });

    const submittedMs = Math.max(...counted.map(e => {
        const stamp = e.submittedAt || e.updatedAt || `${e.date}T23:59:59Z`;
        return new Date(stamp).getTime();
    }));
    const lastUpdatedMs = Math.max(...counted.map(e => {
        const stamp = e.approvedAt || e.submittedAt || e.updatedAt || e.createdAt || `${e.date}T23:59:59Z`;
        return new Date(stamp).getTime();
    }));
    const approver = counted.slice().reverse().find(e => e.approvedBy);

    return {
        id: `apr_${encodeIdPart(userId)}_${weekStart}`,
        employeeId: userId,
        employeeName: user ? user.name : userId,
        avatarInitials: (user && user.avatar_initials) || initialsOf(user ? user.name : userId),
        weekStartDate: weekStart,
        weekEndDate: addDays(weekStart, 6),
        weekRange: fmtRange(weekStart),
        submittedOn: new Date(submittedMs).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
        submittedAt: new Date(submittedMs).toISOString(),
        status: resolveStatus(counted),
        totalSeconds: round2(totalSeconds),
        billableSeconds: round2(billableSeconds),
        nonBillableSeconds: round2(nonBillableSeconds),
        totalHours: round2(totalSeconds / 3600),
        billableHours: round2(billableSeconds / 3600),
        nonBillableHours: round2(nonBillableSeconds / 3600),
        projectCount: projectIds.length,
        projects: projectNames,
        projectIds,
        approvedBy: approver ? approver.approvedBy : undefined,
        lastUpdated: new Date(lastUpdatedMs).toISOString(),
        costRate,
        totalCost: round2(totalCost),
        billableValue: round2(billableValue),
        entries: detailEntries,
    };
}

function listApprovals() {
    const entries = (db.data.entries || []).filter(e => e.status && e.status !== 'DRAFT');
    const groups = new Map();
    entries.forEach(e => {
        if (!e.userId || !e.date) return;
        const weekStart = startOfWeekUTC(e.date);
        const key = `${e.userId}|${weekStart}`;
        if (!groups.has(key)) groups.set(key, { userId: e.userId, weekStart, entries: [] });
        groups.get(key).entries.push(e);
    });

    const approvals = [];
    groups.forEach(g => {
        const approval = buildApproval(g.userId, g.weekStart, g.entries);
        if (approval) approvals.push(approval);
    });

    const rank = { OVERDUE: 0, PENDING: 1, SUBMITTED: 2, REJECTED: 3, APPROVED: 4 };
    approvals.sort((a, b) => {
        const r = rank[a.status] - rank[b.status];
        if (r !== 0) return r;
        return String(b.lastUpdated).localeCompare(String(a.lastUpdated));
    });
    return approvals;
}

// GET /api/approvals — derived weekly requests from real time entries
router.get('/', (req, res) => {
    res.json(listApprovals());
});

// PUT /api/approvals/:id — approve/reject every submitted entry in the week
router.put('/:id', (req, res) => {
    const { status } = req.body;
    if (!['APPROVED', 'REJECTED'].includes(status)) {
        return res.status(400).json({ error: 'Status must be APPROVED or REJECTED' });
    }

    const id = String(req.params.id);
    const lastSep = id.lastIndexOf('_');
    if (!id.startsWith('apr_') || lastSep <= 4) {
        return res.status(400).json({ error: 'Invalid approval id' });
    }
    const userId = decodeIdPart(id.slice(4, lastSep));
    const weekStart = id.slice(lastSep + 1);

    const admin = db.users.findById(req.user.id);
    const adminName = admin ? admin.name : req.user.email;
    const now = new Date().toISOString();

    let updatedCount = 0;
    (db.data.entries || []).forEach(e => {
        if (e.userId !== userId) return;
        if (!e.date || startOfWeekUTC(e.date) !== weekStart) return;
        if (e.status === 'DRAFT' || e.status === 'LOCKED') return;
        e.status = status;
        e.approvedBy = adminName;
        e.approvedById = req.user.id;
        e.approvedAt = now;
        e.updatedAt = now;
        updatedCount += 1;
    });

    if (updatedCount === 0) {
        return res.status(404).json({ error: 'No submitted entries found for this timesheet' });
    }

    const employee = db.users.findById(userId);
    db.notifications.create({
        id: crypto.randomBytes(8).toString('hex'),
        user_id: userId,
        title: `Timesheet ${status === 'APPROVED' ? 'approved' : 'rejected'}`,
        message: `Your timesheet for the week of ${fmtRange(weekStart)} was ${status.toLowerCase()} by ${adminName}.`,
        type: 'APPROVAL',
        is_read: 0,
        email_sent: 0,
        created_at: now,
    });

    db.save();

    writeAudit({
        req,
        module: 'TIMESHEET',
        action: status === 'APPROVED' ? 'APPROVE' : 'REJECT',
        target: { type: 'TIMESHEET', id, name: employee ? employee.name : userId },
        summary: `${status === 'APPROVED' ? 'Approved' : 'Rejected'} ${updatedCount} entr${updatedCount === 1 ? 'y' : 'ies'} for ${employee ? employee.name : userId} (${fmtRange(weekStart)})`,
    });

    const rebuilt = buildApproval(userId, weekStart, db.data.entries || []);
    res.json(rebuilt || { id, status, updatedCount });
});

module.exports = router;
