const path = require('path');
const fs = require('fs');
const bcrypt = require('bcryptjs');

const DATA_DIR = path.join(__dirname, 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');

if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
}

function loadDb() {
    if (fs.existsSync(DB_FILE)) {
        return JSON.parse(fs.readFileSync(DB_FILE, 'utf-8'));
    }
    return { users: [], notifications: [], passwordResetTokens: [], refreshTokens: [] };
}

function saveDb(data) {
    fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2), 'utf-8');
}

function initDb() {
    const data = loadDb();
    if (data.users.length === 0) {
        seedUsers(data);
        saveDb(data);
    }
    return data;
}

function seedUsers(data) {
    const ADMIN_USER = {
        id: 'CRED001/06-22',
        name: 'DHIRAJ VASU',
        email: 'dhiraj@credaec.in',
        role: 'ADMIN',
        department: 'Management',
        designation: 'CEO',
        avatarInitials: 'DV',
        hourlyCostRate: 150,
    };

    const defaultPassword = 'Credence@2026';
    const hash = bcrypt.hashSync(defaultPassword, 10);

    data.users = [{
        id: ADMIN_USER.id,
        name: ADMIN_USER.name,
        email: ADMIN_USER.email,
        password_hash: hash,
        role: ADMIN_USER.role,
        department: ADMIN_USER.department,
        designation: ADMIN_USER.designation,
        avatar_initials: ADMIN_USER.avatarInitials,
        status: 'ACTIVE',
        hourly_cost_rate: ADMIN_USER.hourlyCostRate,
        email_prefs_task_assign: 1,
        email_prefs_task_update: 1,
        email_prefs_approval: 1,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
    }];

    console.log(`Seeded admin user (default password: ${defaultPassword})`);
}

const db = {
    data: initDb(),

    save() {
        saveDb(this.data);
    },

    reload() {
        this.data = loadDb();
    },

    users: {
        findAll() {
            return db.data.users;
        },
        findById(id) {
            return db.data.users.find(u => u.id === id);
        },
        findByEmail(email) {
            return db.data.users.find(u => u.email === email.toLowerCase().trim());
        },
        create(user) {
            db.data.users.push(user);
            db.save();
        },
        update(id, updates) {
            const idx = db.data.users.findIndex(u => u.id === id);
            if (idx !== -1) {
                db.data.users[idx] = { ...db.data.users[idx], ...updates, updated_at: new Date().toISOString() };
                db.save();
                return db.data.users[idx];
            }
            return null;
        },
        delete(id) {
            const idx = db.data.users.findIndex(u => u.id === id);
            if (idx !== -1) {
                db.data.users.splice(idx, 1);
                db.save();
                return true;
            }
            return false;
        },
    },

    notifications: {
        findByUserId(userId) {
            return db.data.notifications.filter(n => n.user_id === userId).sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 50);
        },
        create(notification) {
            db.data.notifications.push(notification);
            db.save();
        },
        markRead(id, userId) {
            const n = db.data.notifications.find(n => n.id === id && n.user_id === userId);
            if (n) { n.is_read = 1; db.save(); return true; }
            return false;
        },
        markAllRead(userId) {
            let count = 0;
            db.data.notifications.forEach(n => {
                if (n.user_id === userId && !n.is_read) { n.is_read = 1; count++; }
            });
            if (count > 0) db.save();
            return count;
        },
        updateEmailSent(id) {
            const n = db.data.notifications.find(n => n.id === id);
            if (n) { n.email_sent = 1; db.save(); }
        },
    },

    passwordResetTokens: {
        create(token) {
            db.data.passwordResetTokens.push(token);
            db.save();
        },
        findValid(token) {
            return db.data.passwordResetTokens.find(t =>
                t.token === token && !t.used && new Date(t.expires_at) > new Date()
            );
        },
        markUsed(token) {
            const t = db.data.passwordResetTokens.find(t => t.token === token);
            if (t) { t.used = 1; db.save(); }
        },
    },

    refreshTokens: {
        create(token) {
            db.data.refreshTokens.push(token);
            db.save();
        },
        findValid(token) {
            return db.data.refreshTokens.find(t =>
                t.token === token && new Date(t.expires_at) > new Date()
            );
        },
        delete(token) {
            const idx = db.data.refreshTokens.findIndex(t => t.token === token);
            if (idx !== -1) { db.data.refreshTokens.splice(idx, 1); db.save(); }
        },
        deleteByUserId(userId) {
            const before = db.data.refreshTokens.length;
            db.data.refreshTokens = db.data.refreshTokens.filter(t => t.user_id !== userId);
            if (db.data.refreshTokens.length !== before) db.save();
        },
    },
};

module.exports = db;
