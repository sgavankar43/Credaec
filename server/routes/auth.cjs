const express = require('express');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('../db.cjs');
const { authenticate } = require('../middleware/auth.cjs');
const emailService = require('../services/emailService.cjs');
const { writeAudit } = require('../services/audit.cjs');

const router = express.Router();

function generateTokens(user) {
    const accessToken = jwt.sign(
        { sub: user.id, role: user.role, email: user.email },
        process.env.JWT_SECRET,
        { expiresIn: process.env.JWT_EXPIRES_IN || '8h' }
    );
    const refreshToken = crypto.randomBytes(40).toString('hex');
    return { accessToken, refreshToken };
}

function presentUser(user) {
    return {
        id: user.id,
        employeeCode: user.employee_code,
        name: user.name,
        email: user.email,
        role: user.role,
        avatarInitials: user.avatar_initials,
        designation: user.designation,
        department: user.department,
    };
}

// POST /api/auth/login
router.post('/login', async (req, res) => {
    const { email, password } = req.body || {};
    if (!email || !password) {
        return res.status(400).json({ error: 'Email and password are required' });
    }

    const normalized = String(email).toLowerCase().trim();
    const { rows } = await db.query('SELECT * FROM users WHERE LOWER(email) = $1', [normalized]);
    const user = rows[0];

    if (!user || !bcrypt.compareSync(password, user.password_hash)) {
        await writeAudit({
            req,
            actor: { id: user ? user.id : 'anonymous', name: email, role: user ? user.role : 'UNKNOWN', email },
            module: 'SECURITY',
            action: 'LOGIN_FAILED',
            severity: 'WARNING',
            target: { type: 'AUTH', name: email },
            summary: `Failed sign-in attempt for ${email}`,
        });
        return res.status(401).json({ error: 'Invalid email or password' });
    }

    if (user.status !== 'ACTIVE') {
        await writeAudit({
            req,
            actor: user,
            module: 'SECURITY',
            action: 'LOGIN_FAILED',
            severity: 'WARNING',
            target: { type: 'AUTH', id: user.id, name: user.name },
            summary: `Blocked sign-in for inactive account ${user.email}`,
        });
        return res.status(403).json({ error: 'Account is deactivated. Contact your administrator.' });
    }

    const { accessToken, refreshToken } = generateTokens(user);
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

    await db.query(
        'INSERT INTO refresh_tokens (token, user_id, expires_at) VALUES ($1, $2, $3)',
        [refreshToken, user.id, expiresAt]
    );

    await writeAudit({
        req,
        actor: user,
        module: 'SECURITY',
        action: 'LOGIN',
        target: { type: 'USER', id: user.id, name: user.name },
        summary: `${user.name} signed in`,
    });

    res.json({
        accessToken,
        refreshToken,
        user: presentUser(user),
    });
});

// POST /api/auth/refresh-token
router.post('/refresh-token', async (req, res) => {
    const { refreshToken } = req.body || {};
    if (!refreshToken) {
        return res.status(400).json({ error: 'Refresh token required' });
    }

    const { rows: tokRows } = await db.query(
        'SELECT * FROM refresh_tokens WHERE token = $1 AND expires_at > NOW()',
        [refreshToken]
    );
    const stored = tokRows[0];
    if (!stored) {
        return res.status(401).json({ error: 'Invalid or expired refresh token' });
    }

    const { rows: userRows } = await db.query('SELECT * FROM users WHERE id = $1', [stored.user_id]);
    const user = userRows[0];
    if (!user || user.status !== 'ACTIVE') {
        return res.status(401).json({ error: 'User not found or inactive' });
    }

    const { accessToken, refreshToken: rotatedToken } = generateTokens(user);
    await db.withTransaction(async (client) => {
        await client.query('DELETE FROM refresh_tokens WHERE token = $1', [refreshToken]);
        await client.query(
            'INSERT INTO refresh_tokens (token, user_id, expires_at) VALUES ($1, $2, $3)',
            [rotatedToken, user.id, stored.expires_at]
        );
    });

    res.json({ accessToken, refreshToken: rotatedToken });
});

// GET /api/auth/me
router.get('/me', authenticate, async (req, res) => {
    const { rows } = await db.query('SELECT * FROM users WHERE id = $1', [req.user.id]);
    const user = rows[0];
    if (!user) {
        return res.status(404).json({ error: 'User not found' });
    }
    res.json({
        ...presentUser(user),
        emailPrefs: {
            taskAssign: !!user.email_prefs_task_assign,
            taskUpdate: !!user.email_prefs_task_update,
            approval: !!user.email_prefs_approval,
        },
    });
});

// PUT /api/auth/preferences
router.put('/preferences', authenticate, async (req, res) => {
    const { rows } = await db.query('SELECT * FROM users WHERE id = $1', [req.user.id]);
    const user = rows[0];
    if (!user || user.status !== 'ACTIVE') {
        return res.status(401).json({ error: 'User not found or inactive' });
    }

    const body = req.body || {};
    const fields = {
        taskAssign: 'email_prefs_task_assign',
        taskUpdate: 'email_prefs_task_update',
        approval: 'email_prefs_approval',
    };

    const setClauses = ['updated_at = NOW()'];
    const params = [user.id];

    for (const [key, column] of Object.entries(fields)) {
        if (body[key] === undefined) continue;
        if (typeof body[key] !== 'boolean') {
            return res.status(400).json({ error: `${key} must be a boolean` });
        }
        params.push(body[key]);
        setClauses.push(`${column} = $${params.length}`);
    }

    const { rows: updatedRows } = await db.query(
        `UPDATE users SET ${setClauses.join(', ')} WHERE id = $1 RETURNING *`,
        params
    );
    const updated = updatedRows[0];

    await writeAudit({
        req,
        actor: updated,
        module: 'SETTINGS',
        action: 'UPDATE',
        target: { type: 'USER', id: updated.id, name: updated.name },
        summary: `${updated.name} updated email notification preferences`,
    });

    res.json({
        taskAssign: !!updated.email_prefs_task_assign,
        taskUpdate: !!updated.email_prefs_task_update,
        approval: !!updated.email_prefs_approval,
    });
});

// POST /api/auth/change-password
router.post('/change-password', authenticate, async (req, res) => {
    const { currentPassword, newPassword } = req.body || {};

    if (!currentPassword || !newPassword) {
        return res.status(400).json({ error: 'Current password and new password are required' });
    }
    if (newPassword.length < 8) {
        return res.status(400).json({ error: 'New password must be at least 8 characters' });
    }

    const { rows } = await db.query('SELECT * FROM users WHERE id = $1', [req.user.id]);
    const user = rows[0];
    if (!user || !bcrypt.compareSync(currentPassword, user.password_hash)) {
        return res.status(401).json({ error: 'Current password is incorrect' });
    }

    const hash = bcrypt.hashSync(newPassword, 10);
    await db.withTransaction(async (client) => {
        await client.query('UPDATE users SET password_hash = $2, updated_at = NOW() WHERE id = $1', [user.id, hash]);
        await client.query('DELETE FROM refresh_tokens WHERE user_id = $1', [user.id]);
    });

    await writeAudit({
        req,
        actor: user,
        module: 'SECURITY',
        action: 'UPDATE',
        severity: 'WARNING',
        target: { type: 'USER', id: user.id, name: user.name },
        summary: `${user.name} changed their password`,
    });

    res.json({ message: 'Password changed successfully' });
});

// POST /api/auth/forgot-password
router.post('/forgot-password', async (req, res) => {
    const { email } = req.body || {};
    if (!email) {
        return res.status(400).json({ error: 'Email is required' });
    }

    const normalized = String(email).toLowerCase().trim();
    const { rows } = await db.query('SELECT * FROM users WHERE LOWER(email) = $1', [normalized]);
    const user = rows[0];

    if (user && user.status === 'ACTIVE') {
        const token = crypto.randomBytes(32).toString('hex');
        const expiresAt = new Date(Date.now() + 30 * 60 * 1000).toISOString();
        await db.query(
            'INSERT INTO password_reset_tokens (token, user_id, expires_at, used) VALUES ($1, $2, $3, FALSE)',
            [token, user.id, expiresAt]
        );

        const appUrl = (process.env.APP_URL || 'http://localhost:5173').replace(/\/+$/, '');
        const resetLink = `${appUrl}/reset-password?token=${token}`;
        const tmpl = emailService.passwordResetTemplate(user, resetLink);
        emailService.sendEmail(user.email, tmpl.subject, tmpl.html).catch(() => {});

        await writeAudit({
            req,
            actor: user,
            module: 'SECURITY',
            action: 'CREATE',
            severity: 'WARNING',
            target: { type: 'PASSWORD_RESET', id: user.id, name: user.email },
            summary: `Password reset requested for ${user.email}`,
        });
    }

    res.json({ message: 'If an account with that email exists, a reset link has been sent.' });
});

// POST /api/auth/reset-password
router.post('/reset-password', async (req, res) => {
    const { token, newPassword } = req.body || {};

    if (!token || !newPassword) {
        return res.status(400).json({ error: 'Token and new password are required' });
    }
    if (newPassword.length < 8) {
        return res.status(400).json({ error: 'New password must be at least 8 characters' });
    }

    const { rows } = await db.query(
        'SELECT * FROM password_reset_tokens WHERE token = $1 AND used = FALSE AND expires_at > NOW()',
        [token]
    );
    const resetToken = rows[0];
    if (!resetToken) {
        return res.status(400).json({ error: 'Invalid or expired reset token' });
    }

    const hash = bcrypt.hashSync(newPassword, 10);
    await db.withTransaction(async (client) => {
        await client.query('UPDATE users SET password_hash = $2, updated_at = NOW() WHERE id = $1', [resetToken.user_id, hash]);
        await client.query('UPDATE password_reset_tokens SET used = TRUE WHERE token = $1', [token]);
        await client.query('DELETE FROM refresh_tokens WHERE user_id = $1', [resetToken.user_id]);
    });

    await writeAudit({
        req,
        actor: { id: resetToken.user_id, name: 'Password Reset', role: 'USER', email: '' },
        module: 'SECURITY',
        action: 'UPDATE',
        severity: 'WARNING',
        target: { type: 'USER', id: resetToken.user_id, name: 'Account password' },
        summary: 'Completed password reset using one-time link',
    });

    res.json({ message: 'Password reset successfully. You can now log in.' });
});

// POST /api/auth/logout
router.post('/logout', async (req, res) => {
    const { refreshToken } = req.body || {};
    if (refreshToken) {
        await db.query('DELETE FROM refresh_tokens WHERE token = $1', [refreshToken]);
    }
    res.json({ message: 'Logged out' });
});

module.exports = router;
