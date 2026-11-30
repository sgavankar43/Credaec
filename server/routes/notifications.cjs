const express = require('express');
const db = require('../db.cjs');
const { authenticate, requireAdmin } = require('../middleware/auth.cjs');
const { createNotification } = require('../services/notifications.cjs');

const router = express.Router();

router.use(authenticate);

// GET /api/notifications
router.get('/', (req, res) => {
    const notifications = db.notifications.findByUserId(req.user.id);
    res.json(notifications.map(n => ({
        id: n.id,
        userId: n.user_id,
        title: n.title,
        message: n.message,
        type: n.type,
        isRead: !!n.is_read,
        emailSent: !!n.email_sent,
        createdAt: n.created_at,
    })));
});

// POST /api/notifications
router.post('/', requireAdmin, (req, res) => {
    const { userId, title, message, type } = req.body || {};

    if (!userId || !title || !message) {
        return res.status(400).json({ error: 'userId, title, and message are required' });
    }
    if (!db.users.findById(userId)) {
        return res.status(404).json({ error: 'User not found' });
    }

    const notification = createNotification({ userId, title, message, type });

    res.status(201).json({
        id: notification.id,
        userId,
        title,
        message,
        type: type || null,
        emailSent: false,
    });
});

// PUT /api/notifications/read-all — must be before /:id/read
router.put('/read-all', (req, res) => {
    const count = db.notifications.markAllRead(req.user.id);
    res.json({ message: `${count} notifications marked as read` });
});

// PUT /api/notifications/:id/read
router.put('/:id/read', (req, res) => {
    const found = db.notifications.markRead(req.params.id, req.user.id);
    if (!found) {
        return res.status(404).json({ error: 'Notification not found' });
    }
    res.json({ message: 'Marked as read' });
});

module.exports = router;
