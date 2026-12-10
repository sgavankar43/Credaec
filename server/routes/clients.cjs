const express = require('express');
const { authenticate, requireAdmin } = require('../middleware/auth.cjs');
const { writeAudit } = require('../services/audit.cjs');
const pmsService = require('../services/pmsService.cjs');

const router = express.Router();

router.use(authenticate);
router.use(requireAdmin);

// GET /api/clients — List & search clients for dropdowns and directory
router.get('/', async (req, res) => {
    const clients = await pmsService.listClients(req.query.q || '');
    res.json(clients);
});

// GET /api/clients/:clientId/projects — Retrieve all projects awarded by that client with financials & margin
router.get('/:clientId/projects', async (req, res) => {
    const data = await pmsService.getClientProjectsWithMetrics(req.params.clientId);
    if (!data) {
        return res.status(404).json({ error: 'Client not found' });
    }
    res.json(data);
});

// GET /api/clients/:id
router.get('/:id', async (req, res) => {
    const client = await pmsService.getClientById(req.params.id);
    if (!client) {
        return res.status(404).json({ error: 'Client not found' });
    }
    res.json(client);
});

// POST /api/clients — Create a new international client
router.post('/', async (req, res) => {
    const client = await pmsService.createClient(req.body || {});
    await writeAudit({
        req,
        module: 'CLIENTS',
        action: 'CREATE',
        target: { type: 'CLIENT', id: client.id, name: client.clientName },
        summary: `Created client ${client.clientName} (${client.country}, ${client.defaultCurrency})`,
    });
    res.status(201).json(client);
});

// PUT /api/clients/:id
router.put('/:id', async (req, res) => {
    const updated = await pmsService.updateClient(req.params.id, req.body || {});
    if (!updated) {
        return res.status(404).json({ error: 'Client not found' });
    }
    await writeAudit({
        req,
        module: 'CLIENTS',
        action: 'UPDATE',
        target: { type: 'CLIENT', id: updated.id, name: updated.clientName },
        summary: `Updated client ${updated.clientName}`,
    });
    res.json(updated);
});

// DELETE /api/clients/:id
router.delete('/:id', async (req, res) => {
    try {
        const deleted = await pmsService.deleteClient(req.params.id);
        if (!deleted) {
            return res.status(404).json({ error: 'Client not found' });
        }
    } catch (err) {
        if (err.code === '23503') {
            return res.status(409).json({ error: 'Cannot delete a client with existing projects' });
        }
        throw err;
    }

    await writeAudit({
        req,
        module: 'CLIENTS',
        action: 'DELETE',
        severity: 'WARNING',
        target: { type: 'CLIENT', id: req.params.id, name: req.params.id },
        summary: `Deleted client ${req.params.id}`,
    });
    res.json({ success: true });
});

module.exports = router;
