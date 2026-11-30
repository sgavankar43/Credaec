const express = require('express');
const { authenticate, requireAdmin } = require('../middleware/auth.cjs');
const { writeAudit } = require('../services/audit.cjs');
const router = express.Router();

router.use(authenticate);
const db = require('../db.cjs');

const isDate = v => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);

router.get('/', (req, res) => {
    res.json(db.data.availability || []);
});

router.post('/', requireAdmin, (req, res) => {
    const body = req.body || {};
    if (!body.title || !body.type || !isDate(body.startDate) || !isDate(body.endDate)) {
        return res.status(400).json({ error: 'title, type, startDate and endDate (YYYY-MM-DD) are required' });
    }
    if (body.endDate < body.startDate) {
        return res.status(400).json({ error: 'endDate cannot be before startDate' });
    }

    const event = {
        id: `av_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
        createdAt: new Date().toISOString(),
        ...body,
    };
    if (!db.data.availability) db.data.availability = [];
    db.data.availability.push(event);
    db.save();

    writeAudit({
        req,
        module: 'USERS',
        action: 'CREATE',
        target: { type: 'AVAILABILITY', id: event.id, name: event.title },
        summary: `Added ${event.type} event ${event.title} (${event.startDate} to ${event.endDate})`,
    });

    res.status(201).json(event);
});

router.put('/:id', requireAdmin, (req, res) => {
    const index = (db.data.availability || []).findIndex(e => e.id === req.params.id);
    if (index === -1) return res.status(404).json({ error: 'Event not found' });

    const body = req.body || {};
    if (body.startDate !== undefined && !isDate(body.startDate)) {
        return res.status(400).json({ error: 'startDate must be YYYY-MM-DD' });
    }
    if (body.endDate !== undefined && !isDate(body.endDate)) {
        return res.status(400).json({ error: 'endDate must be YYYY-MM-DD' });
    }
    const start = body.startDate || db.data.availability[index].startDate;
    const end = body.endDate || db.data.availability[index].endDate;
    if (end < start) {
        return res.status(400).json({ error: 'endDate cannot be before startDate' });
    }

    db.data.availability[index] = {
        ...db.data.availability[index],
        ...body,
        id: db.data.availability[index].id,
    };
    db.save();

    writeAudit({
        req,
        module: 'USERS',
        action: 'UPDATE',
        target: { type: 'AVAILABILITY', id: db.data.availability[index].id, name: db.data.availability[index].title },
        summary: `Updated availability event ${db.data.availability[index].title}`,
    });

    res.json(db.data.availability[index]);
});

router.delete('/:id', requireAdmin, (req, res) => {
    const event = (db.data.availability || []).find(e => e.id === req.params.id);
    if (!event) return res.status(404).json({ error: 'Event not found' });

    db.data.availability = db.data.availability.filter(e => e.id !== req.params.id);
    db.save();

    writeAudit({
        req,
        module: 'USERS',
        action: 'DELETE',
        severity: 'WARNING',
        target: { type: 'AVAILABILITY', id: event.id, name: event.title },
        summary: `Deleted availability event ${event.title}`,
    });

    res.json({ success: true });
});

module.exports = router;
