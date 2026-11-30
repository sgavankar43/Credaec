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
const timerRoutes = require('./routes/timers.cjs');
const entriesRoutes = require('./routes/entries.cjs');
const projectsRoutes = require('./routes/projects.cjs');
const categoriesRoutes = require('./routes/categories.cjs');
const clientsRoutes = require('./routes/clients.cjs');
const payrollRoutes = require('./routes/payroll.cjs');
const invoiceRoutes = require('./routes/invoices.cjs');
const availabilityRoutes = require('./routes/availability.cjs');
const approvalRoutes = require('./routes/approvals.cjs');
const settingsRoutes = require('./routes/settings.cjs');
const auditLogRoutes = require('./routes/auditLogs.cjs');

const app = express();
const PORT = parseInt(process.env.PORT || '5174');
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
            // The app is served over plain HTTP on the LAN (SSL terminates at
            // the Zoraxy proxy) — upgrading subresource requests to HTTPS here
            // breaks the page with ERR_SSL_PROTOCOL_ERROR.
            upgradeInsecureRequests: null,
        },
    },
    crossOriginEmbedderPolicy: false,
    // HSTS belongs on the TLS-terminating proxy, not this plain-HTTP origin.
    hsts: false,
}));

app.use(cors({
    origin: process.env.APP_URL ? [process.env.APP_URL, 'http://localhost:5174'] : true,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE'],
    allowedHeaders: ['Content-Type', 'Authorization'],
}));

// Rate limiting for authentication endpoints
const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 5, // 5 attempts per window
    message: { error: 'Too many login attempts, please try again after 15 minutes' },
    standardHeaders: true,
    legacyHeaders: false,
    validate: { trustProxy: false },
    skip: () => process.env.TS_DISABLE_RATE_LIMIT === '1',
});

// Rate limiting for API endpoints
const apiLimiter = rateLimit({
    windowMs: 60 * 1000, // 1 minute
    max: 100, // 100 requests per minute
    message: { error: 'Too many requests, please slow down' },
    standardHeaders: true,
    legacyHeaders: false,
    validate: { trustProxy: false },
    skip: () => process.env.TS_DISABLE_RATE_LIMIT === '1',
});

app.use(express.json({ limit: '100kb' })); // Invoices with many line items need headroom

app.use('/api/auth/login', authLimiter);
app.use('/api/auth/forgot-password', authLimiter);
app.use('/api/auth/reset-password', authLimiter);
app.use('/api/', apiLimiter);

app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/timers', timerRoutes);
app.use('/api/entries', entriesRoutes);
app.use('/api/projects', projectsRoutes);
app.use('/api/categories', categoriesRoutes);
app.use('/api/clients', clientsRoutes);
app.use('/api/payroll', payrollRoutes);
app.use('/api/invoices', invoiceRoutes);
app.use('/api/availability', availabilityRoutes);
app.use('/api/approvals', approvalRoutes);
app.use('/api/settings', settingsRoutes);
app.use('/api/audit-logs', auditLogRoutes);

const mimeTypes = {
    '.html': 'text/html',
    '.js': 'text/javascript',
    '.css': 'text/css',
    '.json': 'application/json',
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
        // Prevent caching of HTML files
        if (ext === '.html') {
            res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');
        }
    },
}));

app.get('/api/health', (req, res) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// SPA fallback — only for non-API GET requests that don't match static files
app.use((req, res, next) => {
    if (req.method === 'GET' && !req.path.startsWith('/api/') && !req.path.includes('.')) {
        const indexPath = path.join(DIST_DIR, 'index.html');
        if (fs.existsSync(indexPath)) {
            return res.sendFile(indexPath);
        }
    }
    next();
});

// 404 handler for unmatched API routes
app.use('/api', (req, res) => {
    res.status(404).json({ error: 'API endpoint not found' });
});

// 404 for everything else
app.use((req, res) => {
    res.status(404).send('Not found');
});

app.use((err, req, res, _next) => {
    console.error('[Server Error]', err.message);
    res.status(500).json({ error: 'Internal server error' });
});

app.listen(PORT, '0.0.0.0', () => {
    console.log(`\n  Credence Timesheet Server`);
    console.log(`  ─────────────────────────────────`);
    console.log(`  Local:   http://localhost:${PORT}`);
    console.log(`  Network: http://0.0.0.0:${PORT}`);
    console.log(`  API:     http://localhost:${PORT}/api`);
    console.log(`  DB:      JSON file storage`);
    console.log(`  SMTP:    ${process.env.SMTP_HOST && process.env.SMTP_USER !== 'your-email@gmail.com' ? process.env.SMTP_HOST : 'Not configured (console logging)'}`);
    console.log(`  ─────────────────────────────────\n`);
});
