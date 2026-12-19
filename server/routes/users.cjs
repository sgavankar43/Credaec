const express = require('express');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const db = require('../db.cjs');
const { authenticate, requireAdmin } = require('../middleware/auth.cjs');
const { writeAudit } = require('../services/audit.cjs');
const emailService = require('../services/emailService.cjs');
const pmsService = require('../services/pmsService.cjs');

const router = express.Router();
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

router.use(authenticate);

function sanitizeDirectoryUser(user) {
    return {
        id: user.id,
        employeeCode: user.employee_code,
        name: user.name,
        email: user.email,
        role: user.role,
        department: user.department,
        designation: user.designation,
        avatarInitials: user.avatar_initials,
        status: user.status,
    };
}

function makeEmployeeCode() {
    const now = new Date();
    return `CRED${crypto.randomBytes(2).toString('hex').toUpperCase()}/${now.toISOString().slice(2, 4)}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

function buildUserParams({ name, email, role, department, designation, password, employeeCode }) {
    const code = employeeCode ? String(employeeCode).trim() : makeEmployeeCode();
    const id = code;
    const trimmedName = String(name).trim();
    const initials = trimmedName.split(/\s+/).filter(Boolean).map(w => w[0]).join('').toUpperCase().slice(0, 2) || 'US';
    const hash = bcrypt.hashSync(password, 10);

    return {
        id,
        employee_code: code,
        name: trimmedName,
        email: String(email).toLowerCase().trim(),
        password_hash: hash,
        role,
        department: department ? String(department).trim() : null,
        designation: designation ? String(designation).trim() : null,
        avatar_initials: initials,
        status: 'ACTIVE',
    };
}

// Lightweight active directory — available to all authenticated users
router.get('/directory', async (req, res) => {
    const { rows } = await db.query(
        "SELECT id, employee_code, name, email, role, department, designation, avatar_initials, status FROM users WHERE status = 'ACTIVE' ORDER BY name ASC"
    );
    res.json(rows.map(sanitizeDirectoryUser));
});

router.use(requireAdmin);

async function activeAdminCount() {
    const { rows } = await db.query("SELECT COUNT(*)::int AS count FROM users WHERE role = 'ADMIN' AND status = 'ACTIVE'");
    return rows[0].count;
}

// GET /api/users
router.get('/', async (req, res) => {
    const { rows } = await db.query(
        'SELECT id, employee_code, name, email, role, department, designation, avatar_initials, status FROM users ORDER BY name ASC'
    );
    res.json(rows.map(sanitizeDirectoryUser));
});

// POST /api/users
router.post('/', async (req, res) => {
    const { name, email, role, department, designation, password, employeeCode } = req.body || {};

    if (!name || !email || !role || !password) {
        return res.status(400).json({ error: 'Name, email, role, and password are required' });
    }
    if (!['ADMIN', 'EMPLOYEE'].includes(role)) {
        return res.status(400).json({ error: 'Role must be ADMIN or EMPLOYEE' });
    }
    if (String(password).length < 8) {
        return res.status(400).json({ error: 'Password must be at least 8 characters' });
    }

    const normalized = String(email).toLowerCase().trim();
    if (!EMAIL_RE.test(normalized)) {
        return res.status(400).json({ error: 'A valid email address is required' });
    }

    const { rows: existing } = await db.query('SELECT id FROM users WHERE LOWER(email) = $1', [normalized]);
    if (existing.length > 0) {
        return res.status(409).json({ error: 'Email already exists' });
    }

    const u = buildUserParams({ name, email: normalized, role, department, designation, password, employeeCode });
    try {
        const { rows } = await db.query(
            `INSERT INTO users (id, employee_code, name, email, password_hash, role, department, designation, avatar_initials, status)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
             RETURNING *`,
            [u.id, u.employee_code, u.name, u.email, u.password_hash, u.role, u.department, u.designation, u.avatar_initials, u.status]
        );

        const created = rows[0];
        const tmpl = emailService.welcomeTemplate({ name: created.name, email: created.email }, password);
        emailService.sendEmail(created.email, tmpl.subject, tmpl.html).catch(() => {});

        await writeAudit({
            req,
            module: 'USERS',
            action: 'CREATE',
            target: { type: 'USER', id: created.id, name: created.name },
            summary: `Created ${created.role.toLowerCase()} account for ${created.name}`,
        });

        res.status(201).json(sanitizeDirectoryUser(created));
    } catch (err) {
        if (err.code === '23505') {
            return res.status(409).json({ error: 'Employee code or email already exists' });
        }
        throw err;
    }
});

// POST /api/users/bulk — Bulk CSV onboarding
router.post('/bulk', async (req, res) => {
    const rows = req.body && req.body.employees;
    if (!Array.isArray(rows) || rows.length === 0) {
        return res.status(400).json({ error: 'employees array is required and must not be empty' });
    }
    if (rows.length > 500) {
        return res.status(400).json({ error: 'Maximum 500 employees per bulk upload' });
    }

    const defaultPassword = process.env.SEED_DEFAULT_PASSWORD || 'Credence@2026';
    const { rows: existingUsers } = await db.query('SELECT LOWER(email) AS email, employee_code FROM users');
    const seenEmails = new Set(existingUsers.map(u => u.email));
    const seenCodes = new Set(existingUsers.map(u => u.employee_code));

    const toInsert = [];
    const errors = [];

    rows.forEach((row, idx) => {
        const rowNum = idx + 1;
        const name = String(row?.name || '').trim();
        const email = String(row?.email || '').trim().toLowerCase();
        const role = String(row?.role || 'EMPLOYEE').trim().toUpperCase();
        const password = row?.password ? String(row.password) : defaultPassword;
        const employeeCode = row?.employeeCode ? String(row.employeeCode).trim() : '';

        if (!name || !email) {
            errors.push({ row: rowNum, email, reason: 'Name and email are required' });
            return;
        }
        if (!EMAIL_RE.test(email)) {
            errors.push({ row: rowNum, email, reason: 'Invalid email format' });
            return;
        }
        if (!['ADMIN', 'EMPLOYEE'].includes(role)) {
            errors.push({ row: rowNum, email, reason: 'Role must be ADMIN or EMPLOYEE' });
            return;
        }
        if (password.length < 8) {
            errors.push({ row: rowNum, email, reason: 'Password must be at least 8 characters' });
            return;
        }
        if (seenEmails.has(email)) {
            errors.push({ row: rowNum, email, reason: 'Email already exists' });
            return;
        }
        if (employeeCode && seenCodes.has(employeeCode)) {
            errors.push({ row: rowNum, email, reason: `Employee code ${employeeCode} already exists` });
            return;
        }

        seenEmails.add(email);
        const userRecord = buildUserParams({
            name,
            email,
            role,
            department: row?.department || 'General',
            designation: row?.designation || 'Employee',
            password,
            employeeCode: employeeCode || undefined,
        });
        seenCodes.add(userRecord.employee_code);
        toInsert.push({ userRecord, rawPassword: password });
    });

    const created = [];
    if (toInsert.length > 0) {
        await db.withTransaction(async (client) => {
            for (const item of toInsert) {
                const u = item.userRecord;
                const { rows: inserted } = await client.query(
                    `INSERT INTO users (id, employee_code, name, email, password_hash, role, department, designation, avatar_initials, status)
                     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
                     RETURNING *`,
                    [u.id, u.employee_code, u.name, u.email, u.password_hash, u.role, u.department, u.designation, u.avatar_initials, u.status]
                );
                created.push({ row: inserted[0], rawPassword: item.rawPassword });
            }
        });

        let emailsSent = 0;
        for (const item of created) {
            const tmpl = emailService.welcomeTemplate({ name: item.row.name, email: item.row.email }, item.rawPassword);
            const mailRes = await emailService.sendEmail(item.row.email, tmpl.subject, tmpl.html).catch(() => null);
            if (mailRes && (mailRes.messageId || mailRes.logged)) {
                emailsSent += 1;
            }
        }

        await writeAudit({
            req,
            module: 'USERS',
            action: 'CREATE',
            target: { type: 'USER_BULK', id: 'bulk', name: `${created.length} employees` },
            summary: `Bulk onboarded ${created.length} employee account(s) (${errors.length} skipped)`,
        });

        return res.status(201).json({
            createdCount: created.length,
            skippedCount: errors.length,
            emailsSent,
            summary: {
                totalRows: rows.length,
                createdCount: created.length,
                skippedCount: errors.length,
                errorCount: errors.length,
            },
            created: created.map(item => sanitizeDirectoryUser(item.row)),
            errors,
        });
    }

    res.status(201).json({
        createdCount: 0,
        skippedCount: errors.length,
        emailsSent: 0,
        summary: {
            totalRows: rows.length,
            createdCount: 0,
            skippedCount: errors.length,
            errorCount: errors.length,
        },
        created: [],
        errors,
    });
});

// GET /api/users/:id/work-summary — Admin drill-down per employee (projects, hours, base & CR pay)
router.get('/:id/work-summary', async (req, res) => {
    const { rows } = await db.query(
        'SELECT id, employee_code, name, email, role, department, designation, avatar_initials, status FROM users WHERE id = $1',
        [req.params.id]
    );
    if (rows.length === 0) {
        return res.status(404).json({ error: 'User not found' });
    }
    const [projects, ledger] = await Promise.all([
        pmsService.getEmployeeProjects(req.params.id),
        pmsService.listPayoutLedger({ employeeId: req.params.id }),
    ]);
    res.json({
        user: sanitizeDirectoryUser(rows[0]),
        projects,
        ledger,
    });
});

// PUT /api/users/:id
router.put('/:id', async (req, res) => {
    const { rows: existingRows } = await db.query('SELECT * FROM users WHERE id = $1', [req.params.id]);
    const user = existingRows[0];
    if (!user) {
        return res.status(404).json({ error: 'User not found' });
    }

    const { name, email, role, department, designation, status, employeeCode } = req.body || {};
    const updates = {};

    if (name !== undefined) {
        if (!String(name).trim()) return res.status(400).json({ error: 'Name cannot be empty' });
        updates.name = String(name).trim();
        updates.avatar_initials = updates.name.split(/\s+/).filter(Boolean).map(w => w[0]).join('').toUpperCase().slice(0, 2);
    }
    if (email !== undefined) {
        const normalized = String(email).trim().toLowerCase();
        if (!EMAIL_RE.test(normalized)) {
            return res.status(400).json({ error: 'A valid email address is required' });
        }
        const { rows: dup } = await db.query('SELECT id FROM users WHERE LOWER(email) = $1 AND id <> $2', [normalized, user.id]);
        if (dup.length > 0) {
            return res.status(409).json({ error: 'Email already in use' });
        }
        updates.email = normalized;
    }
    if (role !== undefined) {
        if (!['ADMIN', 'EMPLOYEE'].includes(role)) {
            return res.status(400).json({ error: 'Role must be ADMIN or EMPLOYEE' });
        }
        updates.role = role;
    }
    if (department !== undefined) updates.department = department || null;
    if (designation !== undefined) updates.designation = designation || null;
    if (employeeCode !== undefined && String(employeeCode).trim()) {
        updates.employee_code = String(employeeCode).trim();
    }
    if (status !== undefined) {
        if (!['ACTIVE', 'INACTIVE'].includes(status)) {
            return res.status(400).json({ error: 'Status must be ACTIVE or INACTIVE' });
        }
        updates.status = status;
    }

    const losingAdmin =
        user.role === 'ADMIN' &&
        ((updates.role && updates.role !== 'ADMIN') || updates.status === 'INACTIVE');
    if (losingAdmin && (await activeAdminCount()) <= 1) {
        return res.status(400).json({ error: 'At least one active admin account is required' });
    }

    const keys = Object.keys(updates);
    if (keys.length === 0) {
        return res.json(sanitizeDirectoryUser(user));
    }

    const setClauses = ['updated_at = NOW()'];
    const params = [user.id];
    keys.forEach(k => {
        params.push(updates[k]);
        setClauses.push(`${k} = $${params.length}`);
    });

    const { rows: updatedRows } = await db.query(
        `UPDATE users SET ${setClauses.join(', ')} WHERE id = $1 RETURNING *`,
        params
    );

    await writeAudit({
        req,
        module: 'USERS',
        action: 'UPDATE',
        target: { type: 'USER', id: user.id, name: user.name },
        summary: `Updated account for ${user.name}`,
        changes: keys.map(field => ({
            field,
            oldValue: user[field] ?? null,
            newValue: updates[field],
        })),
    });

    res.json(sanitizeDirectoryUser(updatedRows[0]));
});

// GET /api/users/:id/work-summary — Admin drill-down per employee (projects, hours, base & CR pay)
router.get('/:id/work-summary', async (req, res) => {
    const { rows } = await db.query(
        'SELECT id, employee_code, name, email, role, department, designation, avatar_initials, status FROM users WHERE id = $1',
        [req.params.id]
    );
    if (rows.length === 0) {
        return res.status(404).json({ error: 'User not found' });
    }
    const [projects, ledger] = await Promise.all([
        pmsService.getEmployeeProjects(req.params.id),
        pmsService.listPayoutLedger({ employeeId: req.params.id }),
    ]);
    res.json({
        user: sanitizeDirectoryUser(rows[0]),
        projects,
        ledger,
    });
});

// PUT /api/users/:id/password
router.put('/:id/password', async (req, res) => {
    const { newPassword } = req.body || {};
    if (!newPassword || newPassword.length < 8) {
        return res.status(400).json({ error: 'Password must be at least 8 characters' });
    }

    const { rows } = await db.query('SELECT id, name FROM users WHERE id = $1', [req.params.id]);
    const user = rows[0];
    if (!user) {
        return res.status(404).json({ error: 'User not found' });
    }

    const hash = bcrypt.hashSync(newPassword, 10);
    await db.withTransaction(async (client) => {
        await client.query('UPDATE users SET password_hash = $2, updated_at = NOW() WHERE id = $1', [user.id, hash]);
        await client.query('DELETE FROM refresh_tokens WHERE user_id = $1', [user.id]);
    });

    await writeAudit({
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
router.delete('/:id', async (req, res) => {
    const { rows } = await db.query('SELECT * FROM users WHERE id = $1', [req.params.id]);
    const user = rows[0];
    if (!user) {
        return res.status(404).json({ error: 'User not found' });
    }
    if (req.user.id === req.params.id) {
        return res.status(400).json({ error: 'Cannot delete your own account' });
    }
    if (user.role === 'ADMIN' && (await activeAdminCount()) <= 1) {
        return res.status(400).json({ error: 'At least one active admin account is required' });
    }

    try {
        await db.query('DELETE FROM users WHERE id = $1', [user.id]);
    } catch (err) {
        if (err.code === '23503') {
            return res.status(409).json({
                error: 'Cannot delete employee referenced by project assignments, change requests, or payout ledger. Deactivate account instead.',
            });
        }
        throw err;
    }

    await writeAudit({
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
