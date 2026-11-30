const express = require('express');
const { authenticate, requireAdmin } = require('../middleware/auth.cjs');
const { writeAudit } = require('../services/audit.cjs');
const router = express.Router();

router.use(authenticate);
router.use(requireAdmin);
const db = require('../db.cjs');

router.get('/', (req, res) => {
    res.json(db.data.clients || []);
});

router.get('/:id', (req, res) => {
    const client = (db.data.clients || []).find(c => c.id === req.params.id);
    if (!client) return res.status(404).json({ error: 'Client not found' });
    res.json(client);
});

router.post('/', (req, res) => {
    const body = req.body || {};
    if (!body.name) {
        return res.status(400).json({ error: 'Client name is required' });
    }

    if (!db.data.clients) db.data.clients = [];
    const client = {
        id: `client_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
        companyName: body.companyName || body.name,
        currency: 'INR',
        status: 'ACTIVE',
        totalProjects: 0,
        ...body,
        createdAt: new Date().toISOString(),
    };
    db.data.clients.push(client);
    db.save();

    writeAudit({
        req,
        module: 'PROJECTS',
        action: 'CREATE',
        target: { type: 'CLIENT', id: client.id, name: client.name },
        summary: `Created client ${client.name}`,
    });

    res.status(201).json(client);
});

router.put('/:id', (req, res) => {
    const index = (db.data.clients || []).findIndex(c => c.id === req.params.id);
    if (index === -1) return res.status(404).json({ error: 'Client not found' });

    const body = req.body || {};
    if (body.name !== undefined && !body.name) {
        return res.status(400).json({ error: 'Client name cannot be empty' });
    }

    db.data.clients[index] = {
        ...db.data.clients[index],
        ...body,
        id: db.data.clients[index].id,
        updatedAt: new Date().toISOString(),
    };
    db.save();

    writeAudit({
        req,
        module: 'PROJECTS',
        action: 'UPDATE',
        target: { type: 'CLIENT', id: db.data.clients[index].id, name: db.data.clients[index].name },
        summary: `Updated client ${db.data.clients[index].name}`,
    });

    res.json(db.data.clients[index]);
});

router.delete('/:id', (req, res) => {
    const client = (db.data.clients || []).find(c => c.id === req.params.id);
    if (!client) return res.status(404).json({ error: 'Client not found' });

    db.data.clients = db.data.clients.filter(c => c.id !== req.params.id);
    db.save();

    writeAudit({
        req,
        module: 'PROJECTS',
        action: 'DELETE',
        severity: 'WARNING',
        target: { type: 'CLIENT', id: client.id, name: client.name },
        summary: `Deleted client ${client.name}`,
    });

    res.json({ success: true });
});

module.exports = router;
