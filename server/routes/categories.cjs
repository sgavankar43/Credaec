const express = require('express');
const crypto = require('crypto');
const db = require('../db.cjs');
const { authenticate, requireAdmin } = require('../middleware/auth.cjs');
const { writeAudit } = require('../services/audit.cjs');

const router = express.Router();
router.use(authenticate);

const toIso = (v) => (v instanceof Date ? v.toISOString() : (v ?? null));

function mapCategory(r) {
    const isBillable = r.is_billable !== undefined ? Boolean(r.is_billable) : r.work_category !== 'NON_BILLABLE';
    return {
        id: r.id,
        name: r.name,
        workCategory: r.work_category || (isBillable ? 'BILLABLE' : 'NON_BILLABLE'),
        isBillable,
        isNotesRequired: Boolean(r.is_notes_required),
        defaultRate: r.default_rate !== null && r.default_rate !== undefined ? Number(r.default_rate) : null,
        status: r.status || 'ACTIVE',
        usageCount: r.usage_count !== undefined ? Number(r.usage_count) : undefined,
        createdAt: toIso(r.created_at),
        updatedAt: toIso(r.updated_at),
    };
}

// GET /api/categories — Both roles need this for timer & manual entry selection
router.get('/', async (req, res) => {
    const includeInactive = req.user.role === 'ADMIN' && req.query.includeInactive === 'true';
    const workCategory = req.query.workCategory ? String(req.query.workCategory).toUpperCase() : '';
    const clauses = [];
    const params = [];

    if (!includeInactive) {
        clauses.push("tc.status = 'ACTIVE'");
    }
    if (workCategory === 'BILLABLE' || workCategory === 'NON_BILLABLE') {
        params.push(workCategory);
        clauses.push(`tc.work_category = $${params.length}`);
    }

    const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
    const { rows } = await db.query(
        `SELECT tc.*,
                (SELECT COUNT(*)::int FROM time_logs tl WHERE tl.task_category_id = tc.id) AS usage_count
         FROM task_categories tc
         ${where}
         ORDER BY tc.work_category ASC, tc.name ASC`,
        params
    );
    res.json(rows.map(mapCategory));
});

// POST /api/categories — Admin only
router.post('/', requireAdmin, async (req, res) => {
    const body = req.body || {};
    const name = String(body.name || '').trim();
    if (!name) {
        return res.status(400).json({ error: 'Category name is required' });
    }

    const isBillable = body.workCategory
        ? String(body.workCategory).toUpperCase() !== 'NON_BILLABLE'
        : (body.isBillable !== undefined ? Boolean(body.isBillable) : true);
    const workCategory = isBillable ? 'BILLABLE' : 'NON_BILLABLE';
    const isNotesRequired = Boolean(body.isNotesRequired);
    const status = body.status === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE';

    let defaultRate = null;
    if (body.defaultRate !== undefined && body.defaultRate !== null && body.defaultRate !== '') {
        const num = Number(body.defaultRate);
        if (!Number.isFinite(num) || num < 0) {
            return res.status(400).json({ error: 'defaultRate must be a non-negative number' });
        }
        defaultRate = Math.round(num * 100) / 100;
    }

    const id = `cat_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
    try {
        const { rows } = await db.query(
            `INSERT INTO task_categories (id, name, work_category, is_billable, is_notes_required, default_rate, status)
             VALUES ($1, $2, $3, $4, $5, $6, $7)
             RETURNING *`,
            [id, name, workCategory, isBillable, isNotesRequired, defaultRate, status]
        );
        const created = mapCategory({ ...rows[0], usage_count: 0 });
        await writeAudit({
            req,
            module: 'SETTINGS',
            action: 'CREATE',
            target: { type: 'TASK_CATEGORY', id: created.id, name: created.name },
            summary: `Created task category ${created.name} (${created.workCategory})`,
        });
        res.status(201).json(created);
    } catch (err) {
        if (err.code === '23505') {
            return res.status(409).json({ error: `A category named "${name}" already exists.` });
        }
        throw err;
    }
});

// PUT /api/categories/:id — Admin only
router.put('/:id', requireAdmin, async (req, res) => {
    const { rows: existingRows } = await db.query('SELECT * FROM task_categories WHERE id = $1', [req.params.id]);
    if (existingRows.length === 0) {
        return res.status(404).json({ error: 'Category not found' });
    }
    const existing = existingRows[0];
    const body = req.body || {};

    const name = body.name !== undefined ? String(body.name).trim() : existing.name;
    if (!name) {
        return res.status(400).json({ error: 'Category name cannot be empty' });
    }

    const isBillable = body.workCategory !== undefined
        ? String(body.workCategory).toUpperCase() !== 'NON_BILLABLE'
        : (body.isBillable !== undefined ? Boolean(body.isBillable) : Boolean(existing.is_billable));
    const workCategory = isBillable ? 'BILLABLE' : 'NON_BILLABLE';
    const isNotesRequired = body.isNotesRequired !== undefined
        ? Boolean(body.isNotesRequired)
        : Boolean(existing.is_notes_required);
    const status = body.status !== undefined
        ? (body.status === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE')
        : existing.status;

    let defaultRate = existing.default_rate;
    if (body.defaultRate !== undefined) {
        if (body.defaultRate === null || body.defaultRate === '') {
            defaultRate = null;
        } else {
            const num = Number(body.defaultRate);
            if (!Number.isFinite(num) || num < 0) {
                return res.status(400).json({ error: 'defaultRate must be a non-negative number' });
            }
            defaultRate = Math.round(num * 100) / 100;
        }
    }

    try {
        const { rows } = await db.query(
            `UPDATE task_categories
             SET name = $2,
                 work_category = $3,
                 is_billable = $4,
                 is_notes_required = $5,
                 default_rate = $6,
                 status = $7,
                 updated_at = NOW()
             WHERE id = $1
             RETURNING *, (SELECT COUNT(*)::int FROM time_logs tl WHERE tl.task_category_id = $1) AS usage_count`,
            [req.params.id, name, workCategory, isBillable, isNotesRequired, defaultRate, status]
        );
        const updated = mapCategory(rows[0]);
        await writeAudit({
            req,
            module: 'SETTINGS',
            action: 'UPDATE',
            target: { type: 'TASK_CATEGORY', id: updated.id, name: updated.name },
            summary: `Updated task category ${updated.name}`,
        });
        res.json(updated);
    } catch (err) {
        if (err.code === '23505') {
            return res.status(409).json({ error: `A category named "${name}" already exists.` });
        }
        throw err;
    }
});

// DELETE /api/categories/:id — Admin only
router.delete('/:id', requireAdmin, async (req, res) => {
    const { rows } = await db.query('DELETE FROM task_categories WHERE id = $1 RETURNING id, name', [req.params.id]);
    if (rows.length === 0) {
        return res.status(404).json({ error: 'Category not found' });
    }
    const deleted = rows[0];
    await writeAudit({
        req,
        module: 'SETTINGS',
        action: 'DELETE',
        severity: 'WARNING',
        target: { type: 'TASK_CATEGORY', id: deleted.id, name: deleted.name },
        summary: `Deleted task category ${deleted.name}`,
    });
    res.json({ success: true });
});

module.exports = router;
