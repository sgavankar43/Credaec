const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const db = require('../db.cjs');
const { authenticate } = require('../middleware/auth.cjs');
const emailService = require('../services/emailService.cjs');

const router = express.Router();

function generateAccessToken(user) {
    return jwt.sign(
        { sub: user.id, role: user.role, email: user.email },
        process.env.JWT_SECRET,
        { expiresIn: process.env.JWT_EXPIRES_IN || '8h' }
    );
}

function generateRefreshToken() {
    return crypto.randomBytes(40).toString('hex');
}

// POST /api/auth/login
router.post('/login', (req, res) => {
    const { email, password } = req.body;

    if (!email || !password) {
        return res.status(400).json({ error: 'Email and password are required' });
    }

    const user = db.users.findByEmail(email);
    if (!user || user.status !== 'ACTIVE') {
        return res.status(401).json({ error: 'Invalid email or password' });
    }

    const valid = bcrypt.compareSync(password, user.password_hash);
    if (!valid) {
        return res.status(401).json({ error: 'Invalid email or password' });
    }

    const accessToken = generateAccessToken(user);
    const refreshToken = generateRefreshToken();
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

    db.refreshTokens.create({ token: refreshToken, user_id: user.id, expires_at: expiresAt });
    db.users.update(user.id, {});

    res.json({
        accessToken,
        refreshToken,
        user: {
            id: user.id,
            name: user.name,
            email: user.email,
            role: user.role,
            avatarInitials: user.avatar_initials,
            designation: user.designation,
            department: user.department,
        },
    });
});

// POST /api/auth/refresh-token
router.post('/refresh-token', (req, res) => {
    const { refreshToken } = req.body;
    if (!refreshToken) {
        return res.status(400).json({ error: 'Refresh token required' });
    }

    const stored = db.refreshTokens.findValid(refreshToken);
    if (!stored) {
        return res.status(401).json({ error: 'Invalid or expired refresh token' });
    }

    const user = db.users.findById(stored.user_id);
    if (!user || user.status !== 'ACTIVE') {
        return res.status(401).json({ error: 'User not found or inactive' });
    }

    const newAccessToken = generateAccessToken(user);
    res.json({ accessToken: newAccessToken });
});

// GET /api/auth/me
router.get('/me', authenticate, (req, res) => {
    const user = db.users.findById(req.user.id);
    if (!user || user.status !== 'ACTIVE') {
        return res.status(401).json({ error: 'User not found or inactive' });
    }

    res.json({
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        avatarInitials: user.avatar_initials,
        designation: user.designation,
        department: user.department,
        emailPrefs: {
            taskAssign: !!user.email_prefs_task_assign,
            taskUpdate: !!user.email_prefs_task_update,
            approval: !!user.email_prefs_approval,
        },
    });
});

// POST /api/auth/change-password
router.post('/change-password', authenticate, (req, res) => {
    const { currentPassword, newPassword } = req.body;

    if (!currentPassword || !newPassword) {
        return res.status(400).json({ error: 'Current and new password are required' });
    }

    if (newPassword.length < 8) {
        return res.status(400).json({ error: 'Password must be at least 8 characters' });
    }

    const user = db.users.findById(req.user.id);
    if (!user) {
        return res.status(404).json({ error: 'User not found' });
    }

    const valid = bcrypt.compareSync(currentPassword, user.password_hash);
    if (!valid) {
        return res.status(400).json({ error: 'Current password is incorrect' });
    }

    const newHash = bcrypt.hashSync(newPassword, 10);
    db.users.update(user.id, { password_hash: newHash });
    db.refreshTokens.deleteByUserId(user.id);

    const tmpl = emailService.passwordChangedAlertTemplate(user);
    emailService.sendEmail(user.email, tmpl.subject, tmpl.html).catch(() => {});

    res.json({ message: 'Password changed successfully' });
});

// POST /api/auth/forgot-password
router.post('/forgot-password', (req, res) => {
    const { email } = req.body;
    if (!email) {
        return res.status(400).json({ error: 'Email is required' });
    }

    const user = db.users.findByEmail(email);

    if (user && user.status === 'ACTIVE') {
        const token = crypto.randomBytes(32).toString('hex');
        const expiresAt = new Date(Date.now() + 60 * 60 * 1000).toISOString();

        db.passwordResetTokens.create({ token, user_id: user.id, expires_at: expiresAt, used: 0 });

        const baseUrl = process.env.APP_URL || 'http://localhost:5174';
        const resetLink = `${baseUrl}/reset-password?token=${token}`;
        const tmpl = emailService.passwordResetTemplate(user, resetLink);
        emailService.sendEmail(user.email, tmpl.subject, tmpl.html).catch(() => {});
    }

    res.json({ message: 'If the email exists, a reset link has been sent' });
});

// POST /api/auth/reset-password
router.post('/reset-password', (req, res) => {
    const { token, newPassword } = req.body;

    if (!token || !newPassword) {
        return res.status(400).json({ error: 'Token and new password are required' });
    }

    if (newPassword.length < 8) {
        return res.status(400).json({ error: 'Password must be at least 8 characters' });
    }

    const resetToken = db.passwordResetTokens.findValid(token);
    if (!resetToken) {
        return res.status(400).json({ error: 'Invalid or expired reset token' });
    }

    const newHash = bcrypt.hashSync(newPassword, 10);
    db.users.update(resetToken.user_id, { password_hash: newHash });
    db.passwordResetTokens.markUsed(token);
    db.refreshTokens.deleteByUserId(resetToken.user_id);

    res.json({ message: 'Password reset successfully' });
});

// POST /api/auth/logout
router.post('/logout', authenticate, (req, res) => {
    const { refreshToken } = req.body;
    if (refreshToken) {
        db.refreshTokens.delete(refreshToken);
    }
    res.json({ message: 'Logged out' });
});

module.exports = router;
