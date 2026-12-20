const express = require('express');
const { authenticate, requireAdmin } = require('../middleware/auth.cjs');
const { writeAudit } = require('../services/audit.cjs');
const pmsService = require('../services/pmsService.cjs');

const router = express.Router();
router.use(authenticate);
router.use(requireAdmin);

// PATCH /api/change-requests/:crId
router.patch('/:crId', async (req, res) => {
    try {
        const updated = await pmsService.updateChangeRequest(req.params.crId, req.body || {});
        if (!updated) {
            return res.status(404).json({ error: 'Change request not found' });
        }
        await writeAudit({
            req,
            module: 'PROJECTS',
            action: 'UPDATE',
            target: { type: 'CHANGE_REQUEST', id: updated.id, name: updated.title },
            summary: `Updated change request "${updated.title}" (Status: ${updated.status})`,
        });
        res.json(updated);
    } catch (err) {
        if (err.code === '22P02' || err.code === '23514') {
            return res.status(400).json({ error: 'Invalid change request field value' });
        }
        throw err;
    }
});

// POST /api/change-requests/:crId/assignments — Selective staffing + LAST_MINUTE_CHANGE_PAY ledger entry
router.post('/:crId/assignments', async (req, res) => {
    try {
        const assignment = await pmsService.assignEmployeeToChangeRequest(req.params.crId, req.body || {});
        await writeAudit({
            req,
            module: 'PAYOUTS',
            action: 'CREATE',
            target: { type: 'CR_ASSIGNMENT', id: assignment.id, name: assignment.fullName },
            summary: `Assigned ${assignment.fullName} to change request (${assignment.payModel}: ${assignment.extraPayAmount})`,
        });
        res.status(201).json(assignment);
    } catch (err) {
        if (err.code === '23505') {
            return res.status(409).json({ error: 'Employee is already assigned to this change request' });
        }
        if (err.code === '22P02' || err.code === '23514') {
            return res.status(400).json({ error: 'Invalid change request assignment field value' });
        }
        throw err;
    }
});

// PATCH /api/change-requests/:crId/assignments/:assignmentId — Update variable pay or status (PENDING -> APPROVED -> PAID)
router.patch('/:crId/assignments/:assignmentId', async (req, res) => {
    try {
        const updated = await pmsService.updateChangeRequestAssignment(req.params.crId, req.params.assignmentId, req.body || {});
        if (!updated) {
            return res.status(404).json({ error: 'Change request assignment not found' });
        }
        await writeAudit({
            req,
            module: 'PAYOUTS',
            action: 'UPDATE',
            target: { type: 'CR_ASSIGNMENT', id: updated.id, name: updated.fullName },
            summary: `Updated CR payout for ${updated.fullName} (${updated.extraPayAmount}, Status: ${updated.payoutStatus})`,
        });
        res.json(updated);
    } catch (err) {
        if (err.code === '22P02' || err.code === '23514') {
            return res.status(400).json({ error: 'Invalid change request assignment field value' });
        }
        throw err;
    }
});

module.exports = router;
