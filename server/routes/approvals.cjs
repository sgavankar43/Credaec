const express = require('express');
const db = require('../db.cjs');
const { authenticate, requireAdmin } = require('../middleware/auth.cjs');
const { writeAudit } = require('../services/audit.cjs');
const { createNotification } = require('../services/notifications.cjs');

const router = express.Router();
router.use(authenticate);
router.use(requireAdmin);

const DAY_MS = 24 * 60 * 60 * 1000;
const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

const toDateStr = (v) => {
    if (!v) return '';
    if (v instanceof Date) {
        const y = v.getFullYear();
        const m = String(v.getMonth() + 1).padStart(2, '0');
        const d = String(v.getDate()).padStart(2, '0');
        return `${y}-${m}-${d}`;
    }
    return String(v).slice(0, 10);
};

function startOfWeekUTC(dateStr) {
    const d = new Date(`${dateStr}T00:00:00Z`);
    if (Number.isNaN(d.getTime())) return dateStr;
    const offset = (d.getUTCDay() + 6) % 7;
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

function encodeIdPart(value) {
    return String(value).replace(/[^A-Za-z0-9-]/g, (ch) => `~${ch.charCodeAt(0).toString(16).padStart(2, '0')}`);
}

function decodeIdPart(value) {
    return String(value).replace(/~([0-9a-f]{2})/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
}

function initialsOf(name) {
    return String(name || '?')
        .split(/\s+/)
        .filter(Boolean)
        .map((w) => w[0])
        .join('')
        .toUpperCase()
        .slice(0, 2);
}

function entrySeconds(row) {
    const ms = Number(row.duration_ms || 0);
    if (ms > 0) return ms / 1000;
    return Number(row.hours_logged || 0) * 3600;
}

function resolveStatus(entries) {
    const statuses = entries.map((e) => e.status || 'SUBMITTED');
    if (statuses.every((s) => s === 'APPROVED' || s === 'LOCKED')) return 'APPROVED';
    if (statuses.some((s) => s === 'SUBMITTED')) {
        const submittedMs = Math.max(
            ...entries.map((e) => {
                const stamp = e.submitted_at || e.updated_at || e.created_at || `${toDateStr(e.logged_date)}T23:59:59Z`;
                return new Date(stamp).getTime();
            })
        );
        const ageDays = (Date.now() - submittedMs) / DAY_MS;
        if (ageDays >= 3) return 'OVERDUE';
        if (ageDays >= 1) return 'PENDING';
        return 'SUBMITTED';
    }
    if (statuses.some((s) => s === 'REJECTED')) return 'REJECTED';
    return 'PENDING';
}

// Approvals ONLY govern manual entries; live timer entries are automatically verified.
async function fetchManualApprovalRows() {
    const { rows } = await db.query(
        `SELECT tl.*,
                p.title AS project_title,
                p.project_code,
                p.hourly_client_rate,
                p.client_id,
                c.client_name,
                u.name AS employee_name,
                u.employee_code,
                u.avatar_initials,
                u.department,
                u.designation,
                cr.title AS change_request_title,
                tc.name AS task_category_name,
                pa.fixed_pay_amount,
                pa.allocated_hours
         FROM time_logs tl
         LEFT JOIN projects p ON p.id = tl.project_id
         LEFT JOIN clients c ON c.id = p.client_id
         JOIN users u ON u.id = tl.employee_id
         LEFT JOIN change_requests cr ON cr.id = tl.change_request_id
         LEFT JOIN task_categories tc ON tc.id = tl.task_category_id
         LEFT JOIN project_assignments pa ON pa.project_id = tl.project_id AND pa.employee_id = tl.employee_id
         WHERE tl.source = 'MANUAL'
           AND tl.verification_mode = 'REQUIRES_APPROVAL'
           AND tl.status <> 'DRAFT'
         ORDER BY tl.logged_date ASC, tl.created_at ASC`
    );
    return rows;
}

function buildApprovalObject(employeeId, weekStart, rows) {
    if (!rows || rows.length === 0) return null;
    const first = rows[0];
    const totalSeconds = rows.reduce((s, r) => s + entrySeconds(r), 0);
    const billableRows = rows.filter((r) => (r.is_billable !== undefined ? Boolean(r.is_billable) : r.work_category !== 'NON_BILLABLE'));
    const billableSeconds = billableRows.reduce((s, r) => s + entrySeconds(r), 0);
    const nonBillableSeconds = totalSeconds - billableSeconds;

    const projectIds = [...new Set(rows.map((r) => r.project_id).filter(Boolean))];
    const hasOtherProject = rows.some((r) => !r.project_id);
    const projectMap = new Map();
    rows.forEach((r) => {
        const key = r.project_id || 'OTHER';
        if (!projectMap.has(key)) {
            projectMap.set(
                key,
                r.project_id
                    ? (r.project_code ? `${r.project_code}: ${r.project_title}` : r.project_title)
                    : 'Other'
            );
        }
    });
    const projects = Array.from(projectMap.values());

    let totalCost = 0;
    let billableValue = 0;
    const rateSamples = [];
    const detailEntries = rows.map((r) => {
        const seconds = entrySeconds(r);
        const hours = seconds / 3600;
        const isBillable = r.is_billable !== undefined ? Boolean(r.is_billable) : r.work_category !== 'NON_BILLABLE';
        const clientRate = Number(r.hourly_client_rate || 0);
        const fixedPay = Number(r.fixed_pay_amount || 0);
        const allocatedHrs = Number(r.allocated_hours || 0);
        const derivedCostRate = allocatedHrs > 0 && fixedPay > 0 ? fixedPay / allocatedHrs : 0;
        if (derivedCostRate > 0) rateSamples.push(derivedCostRate);
        totalCost += hours * derivedCostRate;
        if (isBillable && r.project_id) billableValue += hours * clientRate;

        return {
            id: r.id,
            date: toDateStr(r.logged_date),
            projectId: r.project_id || null,
            projectCode: r.project_code || '',
            projectName: r.project_title || (r.project_id ? r.project_id : 'Other'),
            clientName: r.client_name || '',
            changeRequestId: r.change_request_id || null,
            changeRequestTitle: r.change_request_title || null,
            taskCategoryId: r.task_category_id || null,
            taskCategoryName: r.task_category_name || null,
            workType: r.work_type || (r.project_id ? 'BASELINE' : 'OTHER'),
            workCategory: r.work_category || (isBillable ? 'BILLABLE' : 'NON_BILLABLE'),
            isBillable,
            source: 'MANUAL',
            verificationMode: 'REQUIRES_APPROVAL',
            hoursLogged: round2(Number(r.hours_logged || hours)),
            durationMs: Number(r.duration_ms || Math.round(seconds * 1000)),
            durationSeconds: round2(seconds),
            status: r.status || 'SUBMITTED',
            notes: r.notes || '',
            startTime: r.start_time instanceof Date ? r.start_time.toISOString() : (r.start_time || null),
            endTime: r.end_time instanceof Date ? r.end_time.toISOString() : (r.end_time || null),
            submittedAt: r.submitted_at instanceof Date ? r.submitted_at.toISOString() : (r.submitted_at || null),
            approvedBy: r.approved_by || null,
            approvedByName: r.approved_by_name || null,
            approvedAt: r.approved_at instanceof Date ? r.approved_at.toISOString() : (r.approved_at || null),
            rejectedReason: r.rejected_reason || null,
        };
    });

    const costRate = rateSamples.length > 0 ? round2(rateSamples.reduce((a, b) => a + b, 0) / rateSamples.length) : 0;
    const pendingManualCount = rows.filter((r) => r.status === 'SUBMITTED').length;

    const submittedMs = Math.max(
        ...rows.map((r) => {
            const stamp = r.submitted_at || r.updated_at || r.created_at || `${toDateStr(r.logged_date)}T23:59:59Z`;
            return new Date(stamp).getTime();
        })
    );
    const lastUpdatedMs = Math.max(
        ...rows.map((r) => {
            const stamp = r.approved_at || r.submitted_at || r.updated_at || r.created_at || `${toDateStr(r.logged_date)}T23:59:59Z`;
            return new Date(stamp).getTime();
        })
    );
    const approverRow = [...rows].reverse().find((r) => r.approved_by_name || r.approved_by);

    return {
        id: `apr_${encodeIdPart(employeeId)}_${weekStart}`,
        employeeId,
        employeeCode: first.employee_code || '',
        employeeName: first.employee_name || employeeId,
        department: first.department || '',
        designation: first.designation || '',
        avatarInitials: first.avatar_initials || initialsOf(first.employee_name || employeeId),
        weekStartDate: weekStart,
        weekEndDate: addDays(weekStart, 6),
        weekRange: fmtRange(weekStart),
        submittedOn: new Date(submittedMs).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
        submittedAt: new Date(submittedMs).toISOString(),
        status: resolveStatus(rows),
        totalSeconds: round2(totalSeconds),
        billableSeconds: round2(billableSeconds),
        nonBillableSeconds: round2(nonBillableSeconds),
        totalHours: round2(totalSeconds / 3600),
        billableHours: round2(billableSeconds / 3600),
        nonBillableHours: round2(nonBillableSeconds / 3600),
        manualEntriesCount: rows.length,
        pendingManualCount,
        projectCount: projects.length,
        projects,
        projectIds: hasOtherProject ? [...projectIds, 'OTHER'] : projectIds,
        approvedBy: approverRow ? (approverRow.approved_by_name || approverRow.approved_by) : undefined,
        approvedAt: approverRow && approverRow.approved_at
            ? (approverRow.approved_at instanceof Date ? approverRow.approved_at.toISOString() : approverRow.approved_at)
            : undefined,
        lastUpdated: new Date(lastUpdatedMs).toISOString(),
        costRate,
        totalCost: round2(totalCost),
        billableValue: round2(billableValue),
        entries: detailEntries,
    };
}

// GET /api/approvals — Manual entries only
router.get('/', async (_req, res) => {
    const rows = await fetchManualApprovalRows();

    const groups = new Map();
    rows.forEach((r) => {
        const loggedDate = toDateStr(r.logged_date);
        if (!r.employee_id || !loggedDate) return;
        const weekStart = startOfWeekUTC(loggedDate);
        const key = `${r.employee_id}|${weekStart}`;
        if (!groups.has(key)) groups.set(key, { employeeId: r.employee_id, weekStart, rows: [] });
        groups.get(key).rows.push(r);
    });

    const approvals = [];
    groups.forEach((g) => {
        const item = buildApprovalObject(g.employeeId, g.weekStart, g.rows);
        if (item) approvals.push(item);
    });

    const rank = { OVERDUE: 0, PENDING: 1, SUBMITTED: 2, REJECTED: 3, APPROVED: 4 };
    approvals.sort((a, b) => {
        const r = rank[a.status] - rank[b.status];
        if (r !== 0) return r;
        return String(b.lastUpdated).localeCompare(String(a.lastUpdated));
    });

    res.json(approvals);
});

// PUT /api/approvals/:id — Approve or reject manual entries only
router.put('/:id', async (req, res) => {
    const { status, rejectedReason, entryIds } = req.body || {};
    const nextStatus = String(status || '').toUpperCase();
    if (!['APPROVED', 'REJECTED'].includes(nextStatus)) {
        return res.status(400).json({ error: 'status must be APPROVED or REJECTED' });
    }

    const id = String(req.params.id);
    const lastSep = id.lastIndexOf('_');
    if (!id.startsWith('apr_') || lastSep <= 4) {
        return res.status(400).json({ error: 'Invalid approval id' });
    }
    const employeeId = decodeIdPart(id.slice(4, lastSep));
    const weekStart = id.slice(lastSep + 1);
    const weekEnd = addDays(weekStart, 6);
    const adminName = req.user.name || req.user.email || 'Administrator';

    let updatedCount = 0;
    if (Array.isArray(entryIds) && entryIds.length > 0) {
        const { rows } = await db.query(
            `UPDATE time_logs
             SET status = $1,
                 approved_by = $2,
                 approved_by_name = $3,
                 approved_at = NOW(),
                 rejected_reason = CASE WHEN $1 = 'REJECTED' THEN $4 ELSE NULL END,
                 updated_at = NOW()
             WHERE employee_id = $5
               AND source = 'MANUAL'
               AND verification_mode = 'REQUIRES_APPROVAL'
               AND logged_date >= $6 AND logged_date <= $7
               AND id = ANY($8::text[])
               AND status NOT IN ('DRAFT', 'LOCKED')
             RETURNING id`,
            [nextStatus, req.user.id, adminName, rejectedReason || null, employeeId, weekStart, weekEnd, entryIds]
        );
        updatedCount = rows.length;
    } else {
        const { rows } = await db.query(
            `UPDATE time_logs
             SET status = $1,
                 approved_by = $2,
                 approved_by_name = $3,
                 approved_at = NOW(),
                 rejected_reason = CASE WHEN $1 = 'REJECTED' THEN $4 ELSE NULL END,
                 updated_at = NOW()
             WHERE employee_id = $5
               AND source = 'MANUAL'
               AND verification_mode = 'REQUIRES_APPROVAL'
               AND logged_date >= $6 AND logged_date <= $7
               AND status NOT IN ('DRAFT', 'LOCKED')
             RETURNING id`,
            [nextStatus, req.user.id, adminName, rejectedReason || null, employeeId, weekStart, weekEnd]
        );
        updatedCount = rows.length;
    }

    if (updatedCount === 0) {
        return res.status(404).json({ error: 'No pending manual entries found for this approval request' });
    }

    try {
        await createNotification({
            userId: employeeId,
            title: `Timesheet ${nextStatus === 'APPROVED' ? 'approved' : 'rejected'}`,
            message: `Your manual time entries (${fmtRange(weekStart)}) were ${nextStatus.toLowerCase()} by ${adminName}.${rejectedReason ? ` Reason: ${rejectedReason}` : ''}`,
            type: 'APPROVAL',
        });
    } catch {
        // Notification must not block approval
    }

    const { rows: empRows } = await db.query('SELECT name FROM users WHERE id = $1', [employeeId]);
    const empName = empRows[0] ? empRows[0].name : employeeId;

    await writeAudit({
        req,
        module: 'APPROVALS',
        action: nextStatus === 'APPROVED' ? 'APPROVE' : 'REJECT',
        target: { type: 'TIMESHEET', id, name: empName },
        summary: `${nextStatus === 'APPROVED' ? 'Approved' : 'Rejected'} ${updatedCount} manual entr${updatedCount === 1 ? 'y' : 'ies'} for ${empName} (${fmtRange(weekStart)})`,
    });

    const refreshedRows = (await fetchManualApprovalRows()).filter(
        (r) => r.employee_id === employeeId && startOfWeekUTC(toDateStr(r.logged_date)) === weekStart
    );
    const rebuilt = buildApprovalObject(employeeId, weekStart, refreshedRows);
    res.json(rebuilt || { id, status: nextStatus, updatedCount });
});

// POST /api/approvals/remind — Notify employees with pending manual entries
router.post('/remind', async (_req, res) => {
    const { rows } = await db.query(
        `SELECT employee_id, COUNT(*)::int AS pending_count
         FROM time_logs
         WHERE source = 'MANUAL' AND verification_mode = 'REQUIRES_APPROVAL' AND status = 'SUBMITTED'
         GROUP BY employee_id`
    );
    let notified = 0;
    for (const row of rows) {
        try {
            await createNotification({
                userId: row.employee_id,
                title: 'Timesheet verification reminder',
                message: `You have ${row.pending_count} manual time ${row.pending_count === 1 ? 'entry' : 'entries'} currently awaiting admin review.`,
                type: 'WARNING',
            });
            notified += 1;
        } catch {
            // continue notifying others
        }
    }
    res.json({ notified, employees: rows.length });
});

module.exports = router;
