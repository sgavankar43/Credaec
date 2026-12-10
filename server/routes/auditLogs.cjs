const express = require('express');
const db = require('../db.cjs');
const { authenticate, requireAdmin } = require('../middleware/auth.cjs');

const router = express.Router();
router.use(authenticate);
router.use(requireAdmin);

// GET /api/audit-logs
router.get('/', async (req, res) => {
    const clauses = [];
    const params = [];

    const { module: mod, action, severity, from, to } = req.query;
    if (mod) {
        params.push(String(mod));
        clauses.push(`module = $${params.length}`);
    }
    if (action) {
        params.push(String(action));
        clauses.push(`action = $${params.length}`);
    }
    if (severity) {
        params.push(String(severity));
        clauses.push(`severity = $${params.length}`);
    }
    if (from) {
        params.push(String(from));
        clauses.push(`timestamp >= $${params.length}`);
    }
    if (to) {
        params.push(String(to));
        clauses.push(`timestamp <= $${params.length}`);
    }

    const limit = Math.min(parseInt(req.query.limit, 10) || 500, 1000);
    params.push(limit);

    const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
    const { rows } = await db.query(
        `SELECT * FROM audit_logs ${where} ORDER BY timestamp DESC LIMIT $${params.length}`,
        params
    );

    res.json(rows.map(r => ({
        id: r.id,
        timestamp: r.timestamp instanceof Date ? r.timestamp.toISOString() : r.timestamp,
        module: r.module,
        action: r.action,
        severity: r.severity,
        performedBy: r.performed_by,
        target: r.target,
        summary: r.summary || '',
        details: r.details || '',
        metadata: r.metadata,
        ...(r.changes ? { changes: r.changes } : {}),
    })));
});

module.exports = router;
