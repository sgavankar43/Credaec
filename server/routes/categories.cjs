const express = require('express');
const { authenticate, requireAdmin } = require('../middleware/auth.cjs');
const { writeAudit } = require('../services/audit.cjs');
const router = express.Router();

router.use(authenticate);
const db = require('../db.cjs');

// Get all task categories (both roles need this for time logging)
router.get('/', (req, res) => {
    res.json(db.data.taskCategories || []);
});

// Create task category (admin only)
router.post('/', requireAdmin, (req, res) => {
    const body = req.body || {};
    if (!body.name) {
        return res.status(400).json({ error: 'Category name is required' });
    }

    if (!db.data.taskCategories) db.data.taskCategories = [];
    const category = {
        id: `cat_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
        isBillable: true,
        isNotesRequired: false,
        ...body,
    };
    db.data.taskCategories.push(category);
    db.save();

    writeAudit({
        req,
        module: 'SETTINGS',
        action: 'CREATE',
        target: { type: 'TASK_CATEGORY', id: category.id, name: category.name },
        summary: `Created task category ${category.name}`,
    });

    res.status(201).json(category);
});

// Update task category (admin only)
router.put('/:id', requireAdmin, (req, res) => {
    const index = (db.data.taskCategories || []).findIndex(c => c.id === req.params.id);
    if (index === -1) return res.status(404).json({ error: 'Category not found' });

    const body = req.body || {};
    if (body.name !== undefined && !body.name) {
        return res.status(400).json({ error: 'Category name cannot be empty' });
    }

    db.data.taskCategories[index] = {
        ...db.data.taskCategories[index],
        ...body,
        id: db.data.taskCategories[index].id,
    };
    db.save();

    writeAudit({
        req,
        module: 'SETTINGS',
        action: 'UPDATE',
        target: { type: 'TASK_CATEGORY', id: db.data.taskCategories[index].id, name: db.data.taskCategories[index].name },
        summary: `Updated task category ${db.data.taskCategories[index].name}`,
    });

    res.json(db.data.taskCategories[index]);
});

// Delete task category (admin only)
router.delete('/:id', requireAdmin, (req, res) => {
    const category = (db.data.taskCategories || []).find(c => c.id === req.params.id);
    if (!category) return res.status(404).json({ error: 'Category not found' });

    db.data.taskCategories = db.data.taskCategories.filter(c => c.id !== req.params.id);
    db.save();

    writeAudit({
        req,
        module: 'SETTINGS',
        action: 'DELETE',
        severity: 'WARNING',
        target: { type: 'TASK_CATEGORY', id: category.id, name: category.name },
        summary: `Deleted task category ${category.name}`,
    });

    res.json({ success: true });
});

module.exports = router;
