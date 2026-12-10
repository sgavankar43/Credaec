const crypto = require('crypto');
const db = require('../db.cjs');

function browserFromUA(req) {
    const ua = (req && req.headers['user-agent']) || '';
    if (/Edg\//.test(ua)) return 'Edge';
    if (/OPR\//.test(ua)) return 'Opera';
    if (/Chrome\//.test(ua)) return 'Chrome';
    if (/Firefox\//.test(ua)) return 'Firefox';
    if (/Safari\//.test(ua)) return 'Safari';
    return 'Unknown';
}

function deviceFromUA(req) {
    const ua = (req && req.headers['user-agent']) || '';
    if (/iPad|Tablet/i.test(ua)) return 'Tablet';
    if (/Mobile|Android|iPhone/i.test(ua)) return 'Mobile';
    return 'Desktop';
}

function clientIp(req) {
    if (!req) return 'unknown';
    const forwarded = req.headers && req.headers['x-forwarded-for'];
    if (forwarded) return String(forwarded).split(',')[0].trim();
    return req.ip || (req.socket && req.socket.remoteAddress) || 'unknown';
}

function actorFromUser(user) {
    if (!user) return { id: 'system', name: 'System', role: 'SYSTEM', email: '' };
    return {
        id: user.id,
        name: user.name,
        role: user.role,
        email: user.email,
    };
}

/**
 * Append an entry to the PostgreSQL audit trail.
 * Never throws so auditing never breaks the request it describes.
 */
async function writeAudit({ req, actor, module, action, severity = 'INFO', target, summary, details, changes }) {
    try {
        let user = null;
        if (actor) {
            user = actor;
        } else if (req && req.user) {
            const { rows } = await db.query('SELECT id, name, role, email FROM users WHERE id = $1', [req.user.id]);
            user = rows[0] || {
                id: req.user.id,
                name: req.user.email,
                role: req.user.role,
                email: req.user.email,
            };
        }

        const id = `audit_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
        const timestamp = new Date().toISOString();
        const performedBy = actorFromUser(user);
        const targetObj = {
            type: (target && target.type) || 'SYSTEM',
            id: (target && target.id) || '',
            name: (target && target.name) || '',
        };
        const metadata = {
            ipAddress: clientIp(req),
            device: deviceFromUA(req),
            browser: browserFromUA(req),
        };

        await db.query(
            `INSERT INTO audit_logs (id, timestamp, module, action, severity, performed_by, target, summary, details, metadata, changes)
             VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7::jsonb, $8, $9, $10::jsonb, $11::jsonb)`,
            [
                id,
                timestamp,
                module,
                action,
                severity,
                JSON.stringify(performedBy),
                JSON.stringify(targetObj),
                summary || '',
                details || '',
                JSON.stringify(metadata),
                changes && changes.length ? JSON.stringify(changes) : null,
            ]
        );

        return { id, timestamp, module, action, severity, performedBy, target: targetObj, summary: summary || '', details: details || '', metadata, changes };
    } catch (err) {
        console.error('[audit] failed to write log:', err.message);
        return null;
    }
}

module.exports = { writeAudit };
