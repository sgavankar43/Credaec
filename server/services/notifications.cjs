const crypto = require('crypto');
const db = require('../db.cjs');
const emailService = require('./emailService.cjs');

// Which user preference gates the email for a notification type. Types without
// an entry (e.g. PROJECT_THRESHOLD) are always emailed.
const PREFERENCE_BY_TYPE = {
    TASK_ASSIGNMENT: 'email_prefs_task_assign',
    TASK_UPDATE: 'email_prefs_task_update',
    APPROVAL: 'email_prefs_approval',
};

function escapeHtml(str) {
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function defaultTemplate(user, title, message) {
    return {
        subject: title,
        html: `<div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;padding:20px;"><div style="background:#003D7A;color:white;padding:20px;border-radius:8px 8px 0 0;"><h2 style="margin:0;">Credence Timesheet</h2></div><div style="background:#f8fafc;padding:24px;border:1px solid #e2e8f0;border-radius:0 0 8px 8px;"><p>Hello <strong>${escapeHtml(user.name)}</strong>,</p><p>${escapeHtml(message)}</p></div></div>`,
    };
}

function templateFor(user, { type, title, message, template }) {
    if (template) return template;
    if (type === 'TASK_ASSIGNMENT') return emailService.taskAssignmentTemplate(user, title);
    if (type === 'TASK_UPDATE') return emailService.taskUpdateTemplate(user, title, message);
    return defaultTemplate(user, title, message);
}

/**
 * Persist an in-app notification and email it when the recipient allows it.
 * Email delivery is fire-and-forget; the notification row is written first so
 * the in-app badge never depends on SMTP availability.
 */
function createNotification({ userId, title, message, type = null, template = null }) {
    const user = db.users.findById(userId);
    if (!user) return null;

    const id = crypto.randomBytes(8).toString('hex');
    const notification = {
        id,
        user_id: userId,
        title,
        message,
        type,
        is_read: 0,
        email_sent: 0,
        created_at: new Date().toISOString(),
    };
    db.notifications.create(notification);

    const prefKey = PREFERENCE_BY_TYPE[type];
    const wantsEmail = prefKey ? !!user[prefKey] : true;
    if (wantsEmail) {
        const { subject, html } = templateFor(user, { type, title, message, template });
        emailService.sendEmail(user.email, subject, html)
            .then(result => {
                if (result.sent || result.logged) db.notifications.updateEmailSent(id);
            })
            .catch(() => {});
    }

    return notification;
}

module.exports = { createNotification };
