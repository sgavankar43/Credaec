const express = require('express');
const db = require('../db.cjs');
const { authenticate, requireAdmin } = require('../middleware/auth.cjs');
const { writeAudit } = require('../services/audit.cjs');

const router = express.Router();
router.use(authenticate);

const BLOCKED_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function deepMerge(base, patch) {
    if (patch === null || typeof patch !== 'object' || Array.isArray(patch)) return patch;
    const out = (base && typeof base === 'object' && !Array.isArray(base)) ? { ...base } : {};
    Object.keys(patch).forEach(key => {
        if (BLOCKED_KEYS.has(key)) return;
        out[key] = deepMerge(out[key], patch[key]);
    });
    return out;
}

async function loadSettingsObj() {
    const { rows } = await db.query('SELECT key, value FROM settings ORDER BY key ASC');
    const result = {};
    rows.forEach(r => {
        result[r.key] = r.value;
    });
    return result;
}

router.get('/', async (req, res) => {
    res.json(await loadSettingsObj());
});

router.put('/', requireAdmin, async (req, res) => {
    const body = req.body;
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
        return res.status(400).json({ error: 'Settings payload must be an object' });
    }

    const previous = await loadSettingsObj();
    const merged = deepMerge(previous, body);

    await db.withTransaction(async (client) => {
        for (const [key, val] of Object.entries(merged)) {
            await client.query(
                `INSERT INTO settings (key, value, updated_at) VALUES ($1, $2::jsonb, NOW())
                 ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`,
                [key, JSON.stringify(val ?? null)]
            );
        }
    });

    const changedSections = Object.keys(body).filter(
        key => JSON.stringify(previous[key]) !== JSON.stringify(body[key])
    );

    await writeAudit({
        req,
        module: 'SETTINGS',
        action: 'UPDATE',
        target: { type: 'SETTINGS', name: 'Application settings' },
        summary: changedSections.length ? `Updated settings: ${changedSections.join(', ')}` : 'Saved settings (no changes)',
        changes: changedSections.map(section => ({
            field: section,
            oldValue: previous[section] ? 'configured' : null,
            newValue: 'configured',
        })),
    });

    res.json(merged);
});

module.exports = router;
