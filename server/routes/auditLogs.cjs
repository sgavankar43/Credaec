const express = require('express');
const { authenticate, requireAdmin } = require('../middleware/auth.cjs');
const router = express.Router();

router.use(authenticate);
router.use(requireAdmin);
const db = require('../db.cjs');

// GET /api/audit-logs
router.get('/', (req, res) => {
    let logs = db.data.auditLogs || [];

    const { module: mod, action, severity, from, to } = req.query;
    if (mod) logs = logs.filter(l => l.module === mod);
    if (action) logs = logs.filter(l => l.action === action);
    if (severity) logs = logs.filter(l => l.severity === severity);
    if (from) logs = logs.filter(l => l.timestamp >= String(from));
    if (to) logs = logs.filter(l => l.timestamp <= String(to));

    const limit = Math.min(parseInt(req.query.limit, 10) || 500, 1000);
    res.json(logs.slice(0, limit));
});

module.exports = router;
