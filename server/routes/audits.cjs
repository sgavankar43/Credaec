const express = require('express');
const { authenticate, requireAdmin } = require('../middleware/auth.cjs');
const pmsService = require('../services/pmsService.cjs');

const router = express.Router();
router.use(authenticate);
router.use(requireAdmin);

const isDate = v => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);

function defaultSixMonthWindow() {
    const now = new Date();
    const year = now.getUTCFullYear();
    const month = now.getUTCMonth(); // 0-11
    if (month < 6) {
        return { startDate: `${year}-01-01`, endDate: `${year}-06-30` };
    }
    return { startDate: `${year}-07-01`, endDate: `${year}-12-31` };
}

// GET /api/audits/six-month?startDate=YYYY-MM-DD&endDate=YYYY-MM-DD
router.get('/six-month', async (req, res) => {
    const defaults = defaultSixMonthWindow();
    const startDate = isDate(req.query.startDate) ? req.query.startDate : defaults.startDate;
    const endDate = isDate(req.query.endDate) ? req.query.endDate : defaults.endDate;

    if (endDate < startDate) {
        return res.status(400).json({ error: 'endDate cannot be before startDate' });
    }

    const report = await pmsService.generateSixMonthAuditReport(startDate, endDate);
    res.json(report);
});

// GET /api/audits/payout-ledger — Immutable PayoutLedger inspection
router.get('/payout-ledger', async (req, res) => {
    const rows = await pmsService.listPayoutLedger({
        projectId: req.query.projectId,
        employeeId: req.query.employeeId,
        status: req.query.status,
    });
    res.json(rows);
});

module.exports = router;
