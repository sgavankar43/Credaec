const express = require('express');
const db = require('../db.cjs');
const { authenticate, requireAdmin } = require('../middleware/auth.cjs');
const { writeAudit } = require('../services/audit.cjs');

const router = express.Router();

router.use(authenticate);

const BLOCKED_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

// Section saves send partial objects; merge them into the stored defaults instead of replacing them.
function deepMerge(base, patch) {
    if (patch === null || typeof patch !== 'object' || Array.isArray(patch)) return patch;
    const out = (base && typeof base === 'object' && !Array.isArray(base)) ? { ...base } : {};
    Object.keys(patch).forEach(key => {
        if (BLOCKED_KEYS.has(key)) return;
        out[key] = deepMerge(out[key], patch[key]);
    });
    return out;
}

router.get('/', (req, res) => {
    res.json(db.data.settings || {});
});

router.put('/', requireAdmin, (req, res) => {
    const body = req.body;
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
        return res.status(400).json({ error: 'Settings payload must be an object' });
    }

    if (!db.data.settings) db.data.settings = {};
    const previous = db.data.settings;
    db.data.settings = deepMerge(previous, body);
    db.save();

    const changedSections = Object.keys(body).filter(
        key => JSON.stringify(previous[key]) !== JSON.stringify(body[key])
    );

    writeAudit({
        req,
        module: 'SETTINGS',
        action: 'UPDATE',
        target: { type: 'SETTINGS', name: 'Application settings' },
        summary: changedSections.length
            ? `Updated settings: ${changedSections.join(', ')}`
            : 'Saved settings (no changes)',
        changes: changedSections.map(section => ({
            field: section,
            oldValue: previous[section] ? 'configured' : null,
            newValue: 'configured',
        })),
    });

    res.json(db.data.settings);
});

module.exports = router;
