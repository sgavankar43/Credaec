const crypto = require('crypto');
const db = require('../db.cjs');
const emailService = require('./emailService.cjs');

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
        html: `<div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;padding:20px;"><div style="background:#003D7A;color:white;padding:20px;border-radius:8px 8px 0 0;"><h2 style="margin:0;">Credence PMS</h2></div><div style="background:#f8fafc;padding:24px;border:1px solid #e2e8f0;border-radius:0 0 8px 8px;"><p>Hello <strong>${escapeHtml(user.name)}</strong>,</p><p>${escapeHtml(message)}</p></div></div>`,
    };
}

function templateFor(user, { type, title, message, template }) {
    if (template) return template;
    if (type === 'TASK_ASSIGNMENT') return emailService.taskAssignmentTemplate(user, title);
    if (type === 'TASK_UPDATE') return emailService.taskUpdateTemplate(user, title, message);
    return defaultTemplate(user, title, message);
}

/**
 * Persist an in-app notification in PostgreSQL and dispatch email if enabled.
 */
async function createNotification({ userId, title, message, type = null, template = null }) {
    const { rows } = await db.query(
        'SELECT id, name, email, email_prefs_task_assign, email_prefs_task_update, email_prefs_approval FROM users WHERE id = $1',
        [userId]
    );
    const user = rows[0];
    if (!user) return null;

    const id = crypto.randomBytes(8).toString('hex');
    const createdAt = new Date().toISOString();

    await db.query(
        `INSERT INTO notifications (id, user_id, title, message, type, is_read, email_sent, created_at)
         VALUES ($1, $2, $3, $4, $5, FALSE, FALSE, $6)`,
        [id, userId, title, message, type, createdAt]
    );

    const prefKey = PREFERENCE_BY_TYPE[type];
    const wantsEmail = prefKey ? !!user[prefKey] : true;
    if (wantsEmail) {
        const { subject, html } = templateFor(user, { type, title, message, template });
        emailService.sendEmail(user.email, subject, html)
            .then(result => {
                if (result.sent || result.logged) {
                    db.query('UPDATE notifications SET email_sent = TRUE WHERE id = $1', [id]).catch(() => {});
                }
            })
            .catch(() => {});
    }

    return {
        id,
        userId,
        title,
        message,
        type,
        isRead: false,
        emailSent: false,
        createdAt,
    };
}

module.exports = { createNotification };
