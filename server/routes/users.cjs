const express = require('express');
const bcrypt = require('bcryptjs');
const db = require('../db.cjs');
const { authenticate, requireAdmin } = require('../middleware/auth.cjs');
const { writeAudit } = require('../services/audit.cjs');
const emailService = require('../services/emailService.cjs');

const router = express.Router();

router.use(authenticate);

function sanitizeDirectoryUser(user) {
    return {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        department: user.department,
        designation: user.designation,
        avatarInitials: user.avatar_initials,
        status: user.status,
    };
}

// Lightweight directory for search/mentions — available to every signed-in user.
router.get('/directory', (req, res) => {
    const users = db.users.findAll()
        .filter(u => u.status === 'ACTIVE')
        .sort((a, b) => a.name.localeCompare(b.name));
    res.json(users.map(sanitizeDirectoryUser));
});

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

function activeAdminCount() {
    return db.users.findAll().filter(u => u.role === 'ADMIN' && u.status === 'ACTIVE').length;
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

    const crypto = require('crypto');
    const now = new Date();
    const id = `CRED${crypto.randomBytes(2).toString('hex').toUpperCase().slice(0, 4)}/${now.toISOString().slice(2, 4)}-${String(now.getMonth() + 1).padStart(2, '0')}`;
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

    writeAudit({
        req,
        module: 'USERS',
        action: 'CREATE',
        target: { type: 'USER', id: newUser.id, name: newUser.name },
        summary: `Created ${newUser.role.toLowerCase()} account for ${newUser.name}`,
    });

    res.status(201).json(sanitizeUser(newUser));
});

// PUT /api/users/:id
router.put('/:id', (req, res) => {
    const user = db.users.findById(req.params.id);
    if (!user) {
        return res.status(404).json({ error: 'User not found' });
    }

    const { name, email, role, department, designation, status, hourlyCostRate } = req.body;
    const updates = {};
    if (name) {
        updates.name = name;
        updates.avatar_initials = String(name).split(/\s+/).filter(Boolean).map(w => w[0]).join('').toUpperCase().slice(0, 2);
    }
    if (email !== undefined) {
        const normalized = String(email).trim().toLowerCase();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) {
            return res.status(400).json({ error: 'A valid email address is required' });
        }
        const existing = db.users.findByEmail(normalized);
        if (existing && existing.id !== user.id) {
            return res.status(409).json({ error: 'Email already in use' });
        }
        updates.email = normalized;
    }
    if (role) {
        if (!['ADMIN', 'EMPLOYEE'].includes(role)) {
            return res.status(400).json({ error: 'Role must be ADMIN or EMPLOYEE' });
        }
        updates.role = role;
    }
    if (department !== undefined) updates.department = department;
    if (designation !== undefined) updates.designation = designation;
    if (status) {
        if (!['ACTIVE', 'INACTIVE'].includes(status)) {
            return res.status(400).json({ error: 'Status must be ACTIVE or INACTIVE' });
        }
        updates.status = status;
    }
    if (hourlyCostRate !== undefined) {
        if (!Number.isFinite(Number(hourlyCostRate)) || Number(hourlyCostRate) < 0) {
            return res.status(400).json({ error: 'hourlyCostRate must be a non-negative number' });
        }
        updates.hourly_cost_rate = Number(hourlyCostRate);
    }

    const losingAdmin =
        user.role === 'ADMIN' &&
        ((updates.role && updates.role !== 'ADMIN') || updates.status === 'INACTIVE');
    if (losingAdmin && activeAdminCount() <= 1) {
        return res.status(400).json({ error: 'At least one active admin account is required' });
    }

    const updated = db.users.update(req.params.id, updates);

    writeAudit({
        req,
        module: 'USERS',
        action: 'UPDATE',
        target: { type: 'USER', id: user.id, name: user.name },
        summary: `Updated account for ${user.name}`,
        changes: Object.keys(updates).map(field => ({
            field,
            oldValue: user[field] ?? null,
            newValue: updates[field],
        })),
    });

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

    writeAudit({
        req,
        module: 'SECURITY',
        action: 'UPDATE',
        severity: 'WARNING',
        target: { type: 'USER', id: user.id, name: user.name },
        summary: `Reset password for ${user.name}`,
    });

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
    if (user.role === 'ADMIN' && activeAdminCount() <= 1) {
        return res.status(400).json({ error: 'At least one active admin account is required' });
    }

    db.users.delete(req.params.id);
    db.refreshTokens.deleteByUserId(req.params.id);
    db.data.notifications = db.data.notifications.filter(n => n.user_id !== req.params.id);
    db.save();

    writeAudit({
        req,
        module: 'USERS',
        action: 'DELETE',
        severity: 'CRITICAL',
        target: { type: 'USER', id: user.id, name: user.name },
        summary: `Deleted account for ${user.name}`,
    });

    res.json({ message: 'User deleted' });
});

module.exports = router;
