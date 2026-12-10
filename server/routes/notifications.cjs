const express = require('express');
const db = require('../db.cjs');
const { authenticate, requireAdmin } = require('../middleware/auth.cjs');
const { createNotification } = require('../services/notifications.cjs');

const router = express.Router();
router.use(authenticate);

// GET /api/notifications
router.get('/', async (req, res) => {
    const { rows } = await db.query(
        'SELECT * FROM notifications WHERE user_id = $1 ORDER BY created_at DESC LIMIT 100',
        [req.user.id]
    );
    res.json(rows.map(n => ({
        id: n.id,
        userId: n.user_id,
        title: n.title,
        message: n.message,
        type: n.type,
        isRead: Boolean(n.is_read),
        emailSent: Boolean(n.email_sent),
        createdAt: n.created_at instanceof Date ? n.created_at.toISOString() : n.created_at,
    })));
});

// POST /api/notifications (admin only)
router.post('/', requireAdmin, async (req, res) => {
    const { userId, title, message, type } = req.body || {};
    if (!userId || !title || !message) {
        return res.status(400).json({ error: 'userId, title, and message are required' });
    }

    const notification = await createNotification({ userId, title, message, type });
    if (!notification) {
        return res.status(404).json({ error: 'User not found' });
    }
    res.status(201).json(notification);
});

// PUT /api/notifications/read-all
router.put('/read-all', async (req, res) => {
    const result = await db.query(
        'UPDATE notifications SET is_read = TRUE WHERE user_id = $1 AND is_read = FALSE',
        [req.user.id]
    );
    res.json({ message: `${result.rowCount} notifications marked as read` });
});

// PUT /api/notifications/:id/read
router.put('/:id/read', async (req, res) => {
    const result = await db.query(
        'UPDATE notifications SET is_read = TRUE WHERE id = $1 AND user_id = $2',
        [req.params.id, req.user.id]
    );
    if (result.rowCount === 0) {
        return res.status(404).json({ error: 'Notification not found' });
    }
    res.json({ message: 'Marked as read' });
});

module.exports = router;
