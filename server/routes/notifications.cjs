const express = require('express');
const crypto = require('crypto');
const db = require('../db.cjs');
const { authenticate, requireAdmin } = require('../middleware/auth.cjs');
const emailService = require('../services/emailService.cjs');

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
    const { userId, title, message, type } = req.body;

    if (!userId || !title || !message) {
        return res.status(400).json({ error: 'userId, title, and message are required' });
    }

    const id = crypto.randomBytes(8).toString('hex');
    const user = db.users.findById(userId);
    if (!user) {
        return res.status(404).json({ error: 'User not found' });
    }

    let emailSent = 0;
    const shouldEmail =
        (type === 'TASK_ASSIGNMENT' && user.email_prefs_task_assign) ||
        (type === 'TASK_UPDATE' && user.email_prefs_task_update) ||
        (type === 'APPROVAL' && user.email_prefs_approval) ||
        !type;

    if (shouldEmail) {
        let tmpl;
        if (type === 'TASK_ASSIGNMENT') {
            tmpl = emailService.taskAssignmentTemplate(user, title);
        } else if (type === 'TASK_UPDATE') {
            tmpl = emailService.taskUpdateTemplate(user, title, message);
        } else {
            tmpl = {
                subject: title,
                html: `<div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;padding:20px;"><div style="background:#0f172a;color:white;padding:20px;border-radius:8px 8px 0 0;"><h2 style="margin:0;">Credence Timesheet</h2></div><div style="background:#f8fafc;padding:24px;border:1px solid #e2e8f0;border-radius:0 0 8px 8px;"><p>Hello <strong>${user.name}</strong>,</p><p>${message}</p></div></div>`
            };
        }
        emailService.sendEmail(user.email, tmpl.subject, tmpl.html).then(result => {
            if (result.sent || result.logged) {
                db.notifications.updateEmailSent(id);
            }
        }).catch(() => {});
        emailSent = 1;
    }

    db.notifications.create({
        id,
        user_id: userId,
        title,
        message,
        type: type || null,
        is_read: 0,
        email_sent: emailSent,
        created_at: new Date().toISOString(),
    });

    res.status(201).json({ id, userId, title, message, type, emailSent: !!emailSent });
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
