const express = require('express');
const { authenticate, requireAdmin } = require('../middleware/auth.cjs');
const { writeAudit } = require('../services/audit.cjs');
const pmsService = require('../services/pmsService.cjs');

const router = express.Router();
router.use(authenticate);

// GET /api/time-logs — Admin sees filtered org logs; Employee sees only own logs
router.get('/', async (req, res) => {
    const isAdmin = req.user.role === 'ADMIN';
    const requestedEmployeeId = req.query.employeeId;

    if (!isAdmin && requestedEmployeeId && requestedEmployeeId !== req.user.id) {
        return res.status(403).json({ error: 'You can only view your own time logs' });
    }

    const logs = await pmsService.listTimeLogs({
        projectId: req.query.projectId,
        clientId: req.query.clientId,
        employeeId: isAdmin ? requestedEmployeeId : req.user.id,
        taskCategoryId: req.query.taskCategoryId,
        workType: req.query.workType,
        workCategory: req.query.workCategory,
        isBillable: req.query.isBillable,
        status: req.query.status,
        source: req.query.source,
        startDate: req.query.startDate,
        endDate: req.query.endDate,
    });
    res.json(logs);
});

// POST /api/time-logs — Record employee hours tagged BASELINE/CHANGE_REQUEST & BILLABLE/NON_BILLABLE
router.post('/', async (req, res) => {
    try {
        const log = await pmsService.createTimeLog(req.body || {}, req.user);
        await writeAudit({
            req,
            module: 'TIME_LOGS',
            action: 'CREATE',
            target: { type: 'TIME_LOG', id: log.id, name: `${log.projectTitle} · ${log.workType} (${log.workCategory})` },
            summary: `Logged ${log.hoursLogged} h (${log.workType}, ${log.workCategory}, ${log.status}) on ${log.projectTitle} for ${log.loggedDate}`,
        });
        res.status(201).json(log);
    } catch (err) {
        if (err.code === '22P02' || err.code === '22007' || err.code === '22008' || err.code === '23503' || err.code === '23514') {
            return res.status(400).json({ error: 'Invalid time log field value or date format' });
        }
        throw err;
    }
});

// POST /api/time-logs/lock — Lock all APPROVED time logs in date range (admin only)
router.post('/lock', requireAdmin, async (req, res) => {
    const { dateFrom, dateTo } = req.body || {};
    const result = await pmsService.lockTimeLogsInRange(dateFrom, dateTo, req.user);
    await writeAudit({
        req,
        module: 'TIME_LOGS',
        action: 'LOCK',
        target: { type: 'TIME_LOG_RANGE', id: `${dateFrom}_${dateTo}`, name: `${dateFrom} to ${dateTo}` },
        summary: `Locked ${result.locked} approved time log${result.locked === 1 ? '' : 's'} (${dateFrom} – ${dateTo})`,
    });
    res.json(result);
});

// POST /api/time-logs/bulk-status — Bulk approve/reject/lock time logs (admin only)
router.post('/bulk-status', requireAdmin, async (req, res) => {
    const { ids, status, rejectedReason } = req.body || {};
    const result = await pmsService.bulkUpdateTimeLogStatus(ids, status, req.user, rejectedReason);
    await writeAudit({
        req,
        module: 'TIME_LOGS',
        action: String(status || '').toUpperCase(),
        target: { type: 'TIME_LOG_BATCH', id: `batch_${Date.now()}`, name: `${result.updated} entries` },
        summary: `Updated ${result.updated} time log${result.updated === 1 ? '' : 's'} to ${String(status || '').toUpperCase()}`,
    });
    res.json(result);
});

// PUT / PATCH /api/time-logs/:id — Update status, billable category, hours, or notes
async function handleUpdate(req, res) {
    try {
        const updated = await pmsService.updateTimeLog(req.params.id, req.body || {}, req.user);
        if (!updated) {
            return res.status(404).json({ error: 'Time log not found' });
        }
        await writeAudit({
            req,
            module: 'TIME_LOGS',
            action: 'UPDATE',
            target: { type: 'TIME_LOG', id: updated.id, name: `${updated.projectTitle} · ${updated.status}` },
            summary: `Updated time log (${updated.hoursLogged} h, ${updated.workCategory}, ${updated.status}) on ${updated.projectTitle}`,
        });
        res.json(updated);
    } catch (err) {
        if (err.code === '22P02' || err.code === '22007' || err.code === '22008' || err.code === '23503' || err.code === '23514') {
            return res.status(400).json({ error: 'Invalid time log field value or date format' });
        }
        throw err;
    }
}
router.put('/:id', handleUpdate);
router.patch('/:id', handleUpdate);

// DELETE /api/time-logs/:id
router.delete('/:id', async (req, res) => {
    const result = await pmsService.deleteTimeLog(req.params.id, req.user);
    if (!result.found) {
        return res.status(404).json({ error: 'Time log not found' });
    }
    await writeAudit({
        req,
        module: 'TIME_LOGS',
        action: 'DELETE',
        severity: 'WARNING',
        target: { type: 'TIME_LOG', id: req.params.id, name: result.deleted.projectTitle },
        summary: `Deleted ${result.deleted.hoursLogged} h time log on ${result.deleted.projectTitle}`,
    });
    res.json({ success: true });
});

module.exports = router;
