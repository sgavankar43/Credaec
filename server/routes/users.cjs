const express = require('express');
const bcrypt = require('bcryptjs');
const db = require('../db.cjs');
const { authenticate, requireAdmin } = require('../middleware/auth.cjs');
const emailService = require('../services/emailService.cjs');

const router = express.Router();

router.use(authenticate);
router.use(requireAdmin);

function sanitizeUser(user) {
    if (!user) return null;
    return {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        department: user.department,
        designation: user.designation,
        avatarInitials: user.avatar_initials,
        status: user.status,
        hourlyCostRate: user.hourly_cost_rate,
    };
}

// GET /api/users
router.get('/', (req, res) => {
    const users = db.users.findAll().sort((a, b) => a.name.localeCompare(b.name));
    res.json(users.map(sanitizeUser));
});

// POST /api/users
router.post('/', (req, res) => {
    const { name, email, role, department, designation, password, hourlyCostRate } = req.body;

    if (!name || !email || !role || !password) {
        return res.status(400).json({ error: 'Name, email, role, and password are required' });
    }

    const existing = db.users.findByEmail(email);
    if (existing) {
        return res.status(409).json({ error: 'Email already exists' });
    }

    const now = new Date();
    const id = `CRED${String(now.getTime()).slice(-3)}/${now.toISOString().slice(2, 4)}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const initials = name.split(' ').map(w => w[0]).join('').toUpperCase().slice(0, 2);
    const hash = bcrypt.hashSync(password, 10);

    const newUser = {
        id,
        name,
        email: email.toLowerCase().trim(),
        password_hash: hash,
        role,
        department: department || null,
        designation: designation || null,
        avatar_initials: initials,
        status: 'ACTIVE',
        hourly_cost_rate: hourlyCostRate || null,
        email_prefs_task_assign: 1,
        email_prefs_task_update: 1,
        email_prefs_approval: 1,
        created_at: now.toISOString(),
        updated_at: now.toISOString(),
    };

    db.users.create(newUser);

    const tmpl = emailService.welcomeTemplate({ name: newUser.name, email: newUser.email }, password);
    emailService.sendEmail(newUser.email, tmpl.subject, tmpl.html).catch(() => {});

    res.status(201).json(sanitizeUser(newUser));
});

// PUT /api/users/:id
router.put('/:id', (req, res) => {
    const user = db.users.findById(req.params.id);
    if (!user) {
        return res.status(404).json({ error: 'User not found' });
    }

    const { name, role, department, designation, status, hourlyCostRate } = req.body;
    const updates = {};
    if (name) updates.name = name;
    if (role) updates.role = role;
    if (department !== undefined) updates.department = department;
    if (designation !== undefined) updates.designation = designation;
    if (status) updates.status = status;
    if (hourlyCostRate !== undefined) updates.hourly_cost_rate = hourlyCostRate;

    const updated = db.users.update(req.params.id, updates);
    res.json(sanitizeUser(updated));
});

// PUT /api/users/:id/password
router.put('/:id/password', (req, res) => {
    const { newPassword } = req.body;
    if (!newPassword || newPassword.length < 8) {
        return res.status(400).json({ error: 'Password must be at least 8 characters' });
    }

    const user = db.users.findById(req.params.id);
    if (!user) {
        return res.status(404).json({ error: 'User not found' });
    }

    const hash = bcrypt.hashSync(newPassword, 10);
    db.users.update(user.id, { password_hash: hash });
    db.refreshTokens.deleteByUserId(user.id);

    res.json({ message: 'Password reset successfully' });
});

// DELETE /api/users/:id
router.delete('/:id', (req, res) => {
    const user = db.users.findById(req.params.id);
    if (!user) {
        return res.status(404).json({ error: 'User not found' });
    }

    if (req.user.id === req.params.id) {
        return res.status(400).json({ error: 'Cannot delete your own account' });
    }

    db.users.delete(req.params.id);
    db.refreshTokens.deleteByUserId(req.params.id);
    db.notifications.data = db.notifications.data || db.data.notifications;
    db.data.notifications = db.data.notifications.filter(n => n.user_id !== req.params.id);
    db.save();

    res.json({ message: 'User deleted' });
});

module.exports = router;
