const path = require('path');
const fs = require('fs');
const bcrypt = require('bcryptjs');

const DATA_DIR = path.join(__dirname, 'data');
// TS_DB_FILE lets QA run against an isolated copy without touching production data.
const DB_FILE = process.env.TS_DB_FILE
    ? path.resolve(process.env.TS_DB_FILE)
    : path.join(DATA_DIR, 'db.json');

if (!fs.existsSync(path.dirname(DB_FILE))) {
    fs.mkdirSync(path.dirname(DB_FILE), { recursive: true });
}

function loadDb() {
    if (fs.existsSync(DB_FILE)) {
        const data = JSON.parse(fs.readFileSync(DB_FILE, 'utf-8'));
        if (!data.activeTimers) data.activeTimers = [];
        if (!data.entries) data.entries = [];
        if (!data.projects) data.projects = [];
        if (!data.clients) data.clients = [];
        if (!data.taskCategories) data.taskCategories = [];
        if (!data.invoices) data.invoices = [];
        if (!data.approvals) data.approvals = [];
        if (!data.availability) data.availability = [];
        if (!data.payrollRuns) data.payrollRuns = [];
        if (!data.payrollRecords) data.payrollRecords = [];
        if (!data.employeeRates) data.employeeRates = [];
        if (!data.auditLogs) data.auditLogs = [];
        if (!data.settings) data.settings = {};
        return data;
    }
    return { users: [], notifications: [], passwordResetTokens: [], refreshTokens: [], activeTimers: [], entries: [], projects: [], clients: [], taskCategories: [], invoices: [], approvals: [], availability: [], payrollRuns: [], payrollRecords: [], employeeRates: [], auditLogs: [], settings: {} };
}

function saveDb(data) {
    fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2), 'utf-8');
}

function initDb() {
    const data = loadDb();
    let changed = false;
    if (data.users.length === 0) {
        seedUsers(data);
        changed = true;
    }
    if (!data.taskCategories || data.taskCategories.length === 0) {
        data.taskCategories = [
            { id: 'cat_eng', name: 'Engineering Design' },
            { id: 'cat_draft', name: 'Drafting' },
            { id: 'cat_model', name: 'Modelling (RISA/ETABS)' },
            { id: 'cat_review', name: 'Review & Coordination' },
            { id: 'cat_calls', name: 'Client Calls' },
            { id: 'cat_meeting', name: 'Internal Meeting' },
            { id: 'cat_training', name: 'Training' },
            { id: 'cat_rework', name: 'Rework / Revisions' },
        ];
        changed = true;
    }
    if (changed) saveDb(data);
    return data;
}

function seedUsers(data) {
    const defaultPassword = 'Credence@2026';
    const hash = bcrypt.hashSync(defaultPassword, 10);
    const now = new Date().toISOString();

    const employees = [
        { id: 'CRED001/06-22', name: 'Dhiraj Vasu', email: 'dhiraj@credaec.in', role: 'ADMIN', department: 'Top Management', designation: 'Co-Founder & CEO', initials: 'DV' },
        { id: 'CRED002/06-22', name: 'Gaurav Kumar', email: 'gaurav@credaec.in', role: 'ADMIN', department: 'Top Management', designation: 'Co-Founder & COO', initials: 'GK' },
        { id: 'CRED003/02-24', name: 'Yogesh Dabhole', email: 'yogesh@credaec.in', role: 'ADMIN', department: 'Top Management', designation: 'Co-Founder & MD', initials: 'YD' },
        { id: 'CRED004/08-22', name: 'Naresh Prajapati', email: 'naresh@credaec.in', role: 'EMPLOYEE', department: 'Structural Department', designation: 'Sr. Structural Design Engineer', initials: 'NP' },
        { id: 'CRED006/02-24', name: 'Abhishek Jondhalekar', email: 'abhishek@credaec.in', role: 'EMPLOYEE', department: 'Structural Department', designation: 'Sr. Structural CAD Engineer', initials: 'AJ' },
        { id: 'CRED007/05-24', name: 'Rajnandini Lad', email: 'rajnandini@credaec.in', role: 'EMPLOYEE', department: 'Structural Department', designation: 'Jr. Structural CAD Engineer', initials: 'RL' },
        { id: 'CRED008/10-24', name: 'Swanand Patil', email: 'swanand@credaec.in', role: 'EMPLOYEE', department: 'Structural Department', designation: 'Jr. Structural CAD Engineer', initials: 'SP' },
        { id: 'CRED012/06-25', name: 'Disha Patil', email: 'disha@credaec.in', role: 'EMPLOYEE', department: 'Structural Department', designation: 'Jr. Structural Engineer', initials: 'DP' },
        { id: 'CRED013/06-25', name: 'Prerana Shinde', email: 'prerana@credaec.in', role: 'EMPLOYEE', department: 'Structural Department', designation: 'Jr. Structural Design Engineer', initials: 'PS' },
        { id: 'CRED014/06-25', name: 'Pranali Patil', email: 'pranali@credaec.in', role: 'EMPLOYEE', department: 'Structural Department', designation: 'Jr. Structural CAD Engineer', initials: 'PP' },
        { id: 'CRED015/06-25', name: 'Rohit More', email: 'rohit@credaec.in', role: 'EMPLOYEE', department: 'Structural Department', designation: 'Jr. Structural CAD Engineer', initials: 'RM' },
        { id: 'CRED021/01-26', name: 'Kailas Mirajkar', email: 'kailas@credaec.in', role: 'EMPLOYEE', department: 'Structural Department', designation: 'Jr. Structural CAD Engineer', initials: 'KM' },
        { id: 'CRED023/01-26', name: 'Ravirekhela Ajith', email: 'ajith@credaec.in', role: 'EMPLOYEE', department: 'Structural Department', designation: 'Jr. Structural Design Engineer', initials: 'RA' },
        { id: 'CRED024/04-26', name: 'Unnati Parmar', email: 'unnati@credaec.in', role: 'EMPLOYEE', department: 'Structural Department', designation: 'Jr. Structural Design Engineer', initials: 'UP' },
        { id: 'CRED025/04-26', name: 'Pranay Gujar', email: 'pranay@credaec.in', role: 'EMPLOYEE', department: 'Structural Department', designation: 'Jr. Structural Design Engineer', initials: 'PG' },
        { id: 'CRED027/03-26', name: 'Anisha Bhosale', email: 'anisha@credaec.in', role: 'EMPLOYEE', department: 'Structural Department', designation: 'Jr. Structural Design Intern', initials: 'AB' },
    ];

    data.users = employees.map(e => ({
        id: e.id,
        name: e.name,
        email: e.email,
        password_hash: hash,
        role: e.role,
        department: e.department,
        designation: e.designation,
        avatar_initials: e.initials,
        status: 'ACTIVE',
        hourly_cost_rate: e.role === 'ADMIN' ? 0 : 0,
        email_prefs_task_assign: 1,
        email_prefs_task_update: 1,
        email_prefs_approval: 1,
        created_at: now,
        updated_at: now,
    }));

    console.log(`Seeded ${employees.length} Credence employees (default password: ${defaultPassword})`);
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
