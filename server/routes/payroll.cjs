const express = require('express');
const { authenticate, requireAdmin } = require('../middleware/auth.cjs');
const { writeAudit } = require('../services/audit.cjs');
const router = express.Router();

router.use(authenticate);
router.use(requireAdmin);
const db = require('../db.cjs');

const parsePeriod = (period) => {
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const [mon, year] = String(period || '').trim().split(/\s+/);
    const idx = months.indexOf(mon);
    if (idx === -1 || !year) return '';
    return `${year}-${String(idx + 1).padStart(2, '0')}`;
};

const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
const roundMoney = (amount) => Math.round((Number(amount) || 0) * 100) / 100;
const secondsToHours = (seconds) => round2((Number(seconds) || 0) / 3600);

// Entries carry millisecond-precision durations; fall back to legacy minute values.
const entrySeconds = (entry) => {
    if (typeof entry.durationMs === 'number') return entry.durationMs / 1000;
    if (typeof entry.durationSeconds === 'number') return entry.durationSeconds;
    if (typeof entry.durationMinutes === 'number') return entry.durationMinutes * 60;
    return 0;
};

const joinDateFromId = (userId) => {
    const match = /\/(\d{2})-(\d{2})$/.exec(userId);
    return match ? `20${match[2]}-${match[1]}-01` : '2026-01-01';
};

// Effective hourly cost = explicit payroll rate, else the rate on the employee profile.
function effectiveRateFor(user) {
    const stored = (db.data.employeeRates || []).find(r => r.employeeId === user.id);
    if (stored && typeof stored.hourlyRate === 'number') {
        return { hourlyRate: stored.hourlyRate, source: 'PAYROLL_RATE' };
    }
    if (typeof user.hourly_cost_rate === 'number' && user.hourly_cost_rate > 0) {
        return { hourlyRate: user.hourly_cost_rate, source: 'EMPLOYEE_PROFILE' };
    }
    return { hourlyRate: 0, source: 'MISSING' };
}

// Get all payroll runs
router.get('/runs', (req, res) => {
    res.json(db.data.payrollRuns || []);
});

// Get payroll records for a run
router.get('/runs/:runId/records', (req, res) => {
    const records = (db.data.payrollRecords || []).filter(r => r.payrollRunId === req.params.runId);
    res.json(records);
});

// Get effective employee rates
router.get('/rates', (req, res) => {
    const users = (db.data.users || []).filter(u => u.role === 'EMPLOYEE');
    res.json(users.map(u => {
        const rate = effectiveRateFor(u);
        return {
            employeeId: u.id,
            employeeName: u.name,
            designation: u.designation || 'Employee',
            department: u.department || 'General',
            hourlyRate: rate.hourlyRate,
            source: rate.source,
        };
    }));
});

// Calculate payroll for a period
router.post('/calculate', (req, res) => {
    const { period } = req.body || {};
    if (!period) return res.status(400).json({ error: 'Period required' });

    const runId = `run_${String(period).replace(/\s/g, '_').toLowerCase()}`;
    const existing = (db.data.payrollRuns || []).find(r => r.period === period);

    // Locked runs are final. Unlocked runs are always recalculated from the latest approved time.
    if (existing && existing.isLocked) return res.json(existing);
    if (existing) {
        db.data.payrollRuns = (db.data.payrollRuns || []).filter(r => r.id !== existing.id);
        db.data.payrollRecords = (db.data.payrollRecords || []).filter(r => r.payrollRunId !== existing.id);
    }

    const periodKey = parsePeriod(period);
    const entries = (db.data.entries || []).filter(e => !periodKey || String(e.date || '').startsWith(periodKey));

    const newRecords = (db.data.users || [])
        .filter(u => u.role === 'EMPLOYEE' && entries.some(e => e.userId === u.id))
        .map(user => {
            const userEntries = entries.filter(e => e.userId === user.id);
            const approvedEntries = userEntries.filter(e => e.status === 'APPROVED' || e.status === 'LOCKED');
            const billableEntries = userEntries.filter(e => e.isBillable);

            const totalSeconds = userEntries.reduce((s, e) => s + entrySeconds(e), 0);
            const approvedSeconds = approvedEntries.reduce((s, e) => s + entrySeconds(e), 0);
            const billableSeconds = billableEntries.reduce((s, e) => s + entrySeconds(e), 0);
            const nonBillableSeconds = totalSeconds - billableSeconds;

            const { hourlyRate } = effectiveRateFor(user);
            // Payroll pays approved work (billable or not); unapproved drafts never hit payroll.
            // Pay is computed from exact seconds, rounded only at the final currency amount.
            const basePay = roundMoney((approvedSeconds / 3600) * hourlyRate);

            return {
                id: `rec_${runId}_${user.id}`,
                payrollRunId: runId,
                employeeId: user.id,
                employeeName: user.name,
                designation: user.designation || 'Employee',
                department: user.department || 'General',
                joinDate: joinDateFromId(user.id),
                totalSeconds: round2(totalSeconds),
                approvedSeconds: round2(approvedSeconds),
                billableSeconds: round2(billableSeconds),
                nonBillableSeconds: round2(nonBillableSeconds),
                totalHours: secondsToHours(totalSeconds),
                approvedHours: secondsToHours(approvedSeconds),
                billableHours: secondsToHours(billableSeconds),
                nonBillableHours: secondsToHours(nonBillableSeconds),
                hourlyRate,
                rateType: 'HOURLY',
                basePay,
                overtimeHours: 0,
                overtimeAmount: 0,
                bonus: 0,
                deductions: 0,
                totalPayable: basePay,
                status: 'DRAFT',
            };
        });

    const admin = db.users.findById(req.user.id);
    const totalApprovedSeconds = newRecords.reduce((s, r) => s + r.approvedSeconds, 0);
    const newRun = {
        id: runId,
        period,
        status: 'DRAFT',
        isLocked: false,
        totalEmployees: newRecords.length,
        totalPayable: roundMoney(newRecords.reduce((s, r) => s + r.totalPayable, 0)),
        totalApprovedSeconds: round2(totalApprovedSeconds),
        totalApprovedHours: secondsToHours(totalApprovedSeconds),
        generatedAt: new Date().toISOString(),
        generatedBy: admin ? admin.name : req.user.email,
    };

    if (!db.data.payrollRuns) db.data.payrollRuns = [];
    if (!db.data.payrollRecords) db.data.payrollRecords = [];
    db.data.payrollRuns.push(newRun);
    db.data.payrollRecords.push(...newRecords);
    db.save();

    writeAudit({
        req,
        module: 'PAYROLL',
        action: 'CREATE',
        target: { type: 'PAYROLL_RUN', id: newRun.id, name: period },
        summary: `Generated payroll for ${period} (${newRecords.length} employees, total ${newRun.totalPayable})`,
    });

    res.json(newRun);
});

// Lock a payroll run
router.post('/runs/:runId/lock', (req, res) => {
    const runs = db.data.payrollRuns || [];
    const index = runs.findIndex(r => r.id === req.params.runId);
    if (index === -1) return res.status(404).json({ error: 'Run not found' });
    if (runs[index].isLocked) return res.status(409).json({ error: 'Payroll run is already locked' });

    runs[index] = { ...runs[index], status: 'LOCKED', isLocked: true, lockedAt: new Date().toISOString() };
    db.data.payrollRuns = runs;
    db.save();

    writeAudit({
        req,
        module: 'PAYROLL',
        action: 'LOCK',
        severity: 'WARNING',
        target: { type: 'PAYROLL_RUN', id: runs[index].id, name: runs[index].period },
        summary: `Locked payroll for ${runs[index].period}`,
    });

    res.json(runs[index]);
});

// Update a payroll record
router.put('/records/:recordId', (req, res) => {
    const records = db.data.payrollRecords || [];
    const index = records.findIndex(r => r.id === req.params.recordId);
    if (index === -1) return res.status(404).json({ error: 'Record not found' });

    const current = records[index];
    const run = (db.data.payrollRuns || []).find(r => r.id === current.payrollRunId);
    if (run && run.isLocked) {
        return res.status(409).json({ error: 'Payroll run is locked and cannot be edited' });
    }

    const body = req.body || {};
    const numericFields = ['overtimeHours', 'overtimeAmount', 'bonus', 'deductions'];
    for (const field of numericFields) {
        if (body[field] !== undefined && !Number.isFinite(Number(body[field]))) {
            return res.status(400).json({ error: `${field} must be a number` });
        }
    }
    if (body.status !== undefined && !['DRAFT', 'APPROVED', 'PAID', 'HOLD'].includes(body.status)) {
        return res.status(400).json({ error: 'Invalid payroll status' });
    }

    const updated = {
        ...current,
        ...body,
        id: current.id,
        payrollRunId: current.payrollRunId,
        employeeId: current.employeeId,
        basePay: current.basePay,
        totalPayable: roundMoney(
            current.basePay +
            Number(body.overtimeAmount ?? current.overtimeAmount ?? 0) +
            Number(body.bonus ?? current.bonus ?? 0) -
            Number(body.deductions ?? current.deductions ?? 0)
        ),
    };
    records[index] = updated;
    db.data.payrollRecords = records;

    if (run) {
        const runRecords = records.filter(r => r.payrollRunId === run.id);
        run.totalPayable = runRecords.reduce((s, r) => s + r.totalPayable, 0);
        db.data.payrollRuns = db.data.payrollRuns.map(r => (r.id === run.id ? run : r));
    }

    db.save();

    writeAudit({
        req,
        module: 'PAYROLL',
        action: 'UPDATE',
        target: { type: 'PAYROLL_RECORD', id: updated.id, name: updated.employeeName },
        summary: `Updated payroll record for ${updated.employeeName} (${current.payrollRunId})`,
    });

    res.json(updated);
});

module.exports = router;
