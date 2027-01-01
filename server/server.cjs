const path = require('path');
const fs = require('fs');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const db = require('./db.cjs');
const authRoutes = require('./routes/auth.cjs');
const userRoutes = require('./routes/users.cjs');
const notificationRoutes = require('./routes/notifications.cjs');
const clientRoutes = require('./routes/clients.cjs');
const projectRoutes = require('./routes/projects.cjs');
const changeRequestRoutes = require('./routes/changeRequests.cjs');
const timeLogRoutes = require('./routes/timeLogs.cjs');
const approvalRoutes = require('./routes/approvals.cjs');
const timerRoutes = require('./routes/timers.cjs');
const categoryRoutes = require('./routes/categories.cjs');
const calendarRoutes = require('./routes/calendar.cjs');
const auditRoutes = require('./routes/audits.cjs');
const settingsRoutes = require('./routes/settings.cjs');
const auditLogRoutes = require('./routes/auditLogs.cjs');

const app = express();
const PORT = parseInt(process.env.PORT || '5174', 10);
const DIST_DIR = path.join(__dirname, '..', 'dist');

app.set('trust proxy', true);

app.use(helmet({
    contentSecurityPolicy: {
        useDefaults: true,
        directives: {
            defaultSrc: ["'self'"],
            scriptSrc: ["'self'", "'unsafe-inline'"],
            styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
            imgSrc: ["'self'", 'data:', 'https:'],
            connectSrc: ["'self'"],
            fontSrc: ["'self'", "https://fonts.gstatic.com"],
            objectSrc: ["'none'"],
            mediaSrc: ["'self'"],
            frameSrc: ["'none'"],
            upgradeInsecureRequests: null,
        },
    },
    crossOriginEmbedderPolicy: false,
    hsts: false,
}));

app.use(cors({
    origin: process.env.APP_URL ? [process.env.APP_URL, 'http://localhost:5174'] : true,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
    allowedHeaders: ['Content-Type', 'Authorization'],
}));

const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 5,
    message: { error: 'Too many login attempts, please try again after 15 minutes' },
    standardHeaders: true,
    legacyHeaders: false,
    validate: { trustProxy: false },
    skip: () => process.env.TS_DISABLE_RATE_LIMIT === '1',
});

const apiLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 200,
    message: { error: 'Too many requests, please slow down' },
    standardHeaders: true,
    legacyHeaders: false,
    validate: { trustProxy: false },
    skip: () => process.env.TS_DISABLE_RATE_LIMIT === '1',
});

app.use(express.json({ limit: '250kb' }));

app.use('/api/auth/login', authLimiter);
app.use('/api/auth/forgot-password', authLimiter);
app.use('/api/auth/reset-password', authLimiter);
app.use('/api/', apiLimiter);

app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/clients', clientRoutes);
app.use('/api/projects', projectRoutes);
app.use('/api/change-requests', changeRequestRoutes);
app.use('/api/time-logs', timeLogRoutes);
app.use('/api/approvals', approvalRoutes);
app.use('/api/timers', timerRoutes);
app.use('/api/categories', categoryRoutes);
app.use('/api/calendar', calendarRoutes);
app.use('/api/audits', auditRoutes);
app.use('/api/settings', settingsRoutes);
app.use('/api/audit-logs', auditLogRoutes);

const mimeTypes = {
    '.html': 'text/html',
    '.js': 'text/javascript',
    '.css': 'text/css',
    '.json': 'application/json',
    '.webmanifest': 'application/manifest+json',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.svg': 'image/svg+xml',
    '.ico': 'image/x-icon',
    '.woff': 'font/woff',
    '.woff2': 'font/woff2',
    '.ttf': 'font/ttf',
    '.map': 'application/json',
};

app.use(express.static(DIST_DIR, {
    setHeaders: (res, filePath) => {
        const ext = path.extname(filePath);
        if (mimeTypes[ext]) {
            res.setHeader('Content-Type', mimeTypes[ext]);
        }
        if (ext === '.html') {
            res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');
        }
    },
}));

app.get('/api/health', async (req, res) => {
    await db.query('SELECT 1');
    res.json({ status: 'ok', database: 'postgresql', timestamp: new Date().toISOString() });
});

app.use((req, res, next) => {
    if (req.method === 'GET' && !req.path.startsWith('/api/') && !req.path.includes('.')) {
        const indexPath = path.join(DIST_DIR, 'index.html');
        if (fs.existsSync(indexPath)) {
            return res.sendFile(indexPath);
        }
    }
    next();
});

app.use('/api', (req, res) => {
    res.status(404).json({ error: 'API endpoint not found' });
});

app.use((req, res) => {
    res.status(404).send('Not found');
});

app.use((err, req, res, _next) => {
    const status = err.status && err.status >= 400 && err.status < 500 ? err.status : 500;
    if (status >= 500) {
        console.error('[Server Error]', err);
    }
    res.status(status).json({ error: status >= 500 ? 'Internal server error' : err.message });
});

async function start() {
    await db.init();

    let dbLabel = 'PostgreSQL';
    try {
        const parsed = new URL(process.env.QA_DATABASE_URL || process.env.DATABASE_URL);
        dbLabel = `PostgreSQL (${parsed.hostname}:${parsed.port || 5432}${parsed.pathname}${process.env.PG_SCHEMA ? `?schema=${process.env.PG_SCHEMA}` : ''})`;
    } catch {
        dbLabel = 'PostgreSQL';
    }

    const server = app.listen(PORT, '0.0.0.0', () => {
        console.log(`\n  Credence PMS Server`);
        console.log(`  ─────────────────────────────────`);
        console.log(`  Local:   http://localhost:${PORT}`);
        console.log(`  Network: http://0.0.0.0:${PORT}`);
        console.log(`  API:     http://localhost:${PORT}/api`);
        console.log(`  DB:      ${dbLabel}`);
        console.log(`  SMTP:    ${process.env.SMTP_HOST && process.env.SMTP_USER !== 'your-email@gmail.com' ? process.env.SMTP_HOST : 'Not configured (console logging)'}`);
        console.log(`  ─────────────────────────────────\n`);
    });

    const shutdown = () => {
        server.close(async () => {
            await db.close().catch(() => {});
            process.exit(0);
        });
    };
    process.on('SIGINT', shutdown);
    process.on('SIGTERM', shutdown);
}

start().catch(err => {
    console.error('[Startup Error]', err);
    process.exit(1);
});
