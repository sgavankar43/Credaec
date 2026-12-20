const express = require('express');
const { authenticate } = require('../middleware/auth.cjs');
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
        employeeId: isAdmin ? requestedEmployeeId : req.user.id,
        workType: req.query.workType,
        startDate: req.query.startDate,
        endDate: req.query.endDate,
    });
    res.json(logs);
});

// POST /api/time-logs — Record employee hours tagged BASELINE or CHANGE_REQUEST
router.post('/', async (req, res) => {
    try {
        const log = await pmsService.createTimeLog(req.body || {}, req.user);
        await writeAudit({
            req,
            module: 'TIME_LOGS',
            action: 'CREATE',
            target: { type: 'TIME_LOG', id: log.id, name: `${log.projectTitle} · ${log.workType}` },
            summary: `Logged ${log.hoursLogged} h (${log.workType}) on ${log.projectTitle} for ${log.loggedDate}`,
        });
        res.status(201).json(log);
    } catch (err) {
        if (err.code === '22P02' || err.code === '22007' || err.code === '22008' || err.code === '23503' || err.code === '23514') {
            return res.status(400).json({ error: 'Invalid time log field value or date format' });
        }
        throw err;
    }
});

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
