const crypto = require('crypto');
const db = require('../db.cjs');

const MAX_LOGS = 1000;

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
 * Append an entry to the persistent audit trail.
 * Never throws — auditing must not break the request it describes.
 */
function writeAudit({ req, actor, module, action, severity = 'INFO', target, summary, details, changes }) {
    try {
        if (!db.data.auditLogs) db.data.auditLogs = [];

        let user = null;
        if (actor) {
            user = actor;
        } else if (req && req.user) {
            user = db.users.findById(req.user.id) || {
                id: req.user.id,
                name: req.user.email,
                role: req.user.role,
                email: req.user.email,
            };
        }

        const entry = {
            id: `audit_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`,
            timestamp: new Date().toISOString(),
            module,
            action,
            severity,
            performedBy: actorFromUser(user),
            target: {
                type: (target && target.type) || 'SYSTEM',
                id: (target && target.id) || '',
                name: (target && target.name) || '',
            },
            summary: summary || '',
            details: details || '',
            metadata: {
                ipAddress: clientIp(req),
                device: deviceFromUA(req),
                browser: browserFromUA(req),
            },
        };
        if (changes && changes.length) entry.changes = changes;

        db.data.auditLogs.unshift(entry);
        if (db.data.auditLogs.length > MAX_LOGS) {
            db.data.auditLogs.length = MAX_LOGS;
        }
        db.save();
        return entry;
    } catch (err) {
        console.error('[audit] failed to write log:', err.message);
        return null;
    }
}

module.exports = { writeAudit };
