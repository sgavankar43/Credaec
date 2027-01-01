const express = require('express');
const crypto = require('crypto');
const db = require('../db.cjs');
const { authenticate, requireAdmin } = require('../middleware/auth.cjs');
const { writeAudit } = require('../services/audit.cjs');
const { isValidDateStr } = require('../services/pmsService.cjs');

const router = express.Router();
router.use(authenticate);

const EVENT_TYPES = ['MEETING', 'DEADLINE', 'MILESTONE', 'HOLIDAY', 'COMPANY', 'OTHER'];
const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?$/;
const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

const toIso = v => (v instanceof Date ? v.toISOString() : (v ?? null));
const toTimeStr = v => {
    if (!v) return null;
    const s = String(v);
    return s.length >= 5 ? s.slice(0, 5) : s;
};
const toDateStr = v => {
    if (!v) return null;
    if (v instanceof Date) {
        const y = v.getFullYear();
        const m = String(v.getMonth() + 1).padStart(2, '0');
        const d = String(v.getDate()).padStart(2, '0');
        return `${y}-${m}-${d}`;
    }
    return String(v).slice(0, 10);
};
const newId = () => `evt_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;

function normalizeTime(value, fieldName) {
    if (value === undefined || value === null || String(value).trim() === '') return null;
    const str = String(value).trim();
    const match = TIME_RE.exec(str);
    if (!match) {
        const err = new Error(`${fieldName} must be a valid HH:MM time`);
        err.status = 400;
        throw err;
    }
    return `${match[1]}:${match[2]}:00`;
}

function monthDateBounds(monthStr) {
    const [year, month] = monthStr.split('-').map(Number);
    const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
    return {
        startDate: `${monthStr}-01`,
        endDate: `${monthStr}-${String(lastDay).padStart(2, '0')}`,
    };
}

function mapEvent(r) {
    return {
        id: r.id,
        title: r.title,
        description: r.description || '',
        eventDate: toDateStr(r.event_date),
        startTime: toTimeStr(r.start_time),
        endTime: toTimeStr(r.end_time),
        isAllDay: Boolean(r.is_all_day),
        eventType: r.event_type,
        location: r.location || '',
        projectId: r.project_id || null,
        projectCode: r.project_code || null,
        projectTitle: r.project_title || null,
        createdBy: r.created_by || null,
        createdByName: r.created_by_name || null,
        createdAt: toIso(r.created_at),
        updatedAt: toIso(r.updated_at),
    };
}

const EVENT_SELECT = `
    SELECT ce.*,
           p.project_code,
           p.title AS project_title,
           u.name AS created_by_name
    FROM calendar_events ce
    LEFT JOIN projects p ON p.id = ce.project_id
    LEFT JOIN users u ON u.id = ce.created_by
`;

async function fetchEventById(id) {
    const { rows } = await db.query(`${EVENT_SELECT} WHERE ce.id = $1`, [id]);
    return rows[0] ? mapEvent(rows[0]) : null;
}

async function assertProjectExists(projectId) {
    if (!projectId) return;
    const { rows } = await db.query('SELECT id FROM projects WHERE id = $1', [projectId]);
    if (rows.length === 0) {
        const err = new Error('Linked project not found');
        err.status = 400;
        throw err;
    }
}

// GET /api/calendar — Visible to both ADMIN and EMPLOYEE
router.get('/', async (req, res) => {
    const clauses = [];
    const params = [];

    if (req.query.date !== undefined && req.query.date !== '') {
        const d = String(req.query.date).trim();
        if (!isValidDateStr(d)) {
            return res.status(400).json({ error: 'date must be a valid YYYY-MM-DD date' });
        }
        params.push(d);
        clauses.push(`ce.event_date = $${params.length}`);
    } else if (req.query.month !== undefined && req.query.month !== '') {
        const month = String(req.query.month).trim();
        if (!MONTH_RE.test(month)) {
            return res.status(400).json({ error: 'month must be a valid YYYY-MM value' });
        }
        const { startDate, endDate } = monthDateBounds(month);
        params.push(startDate, endDate);
        clauses.push(`ce.event_date >= $${params.length - 1} AND ce.event_date <= $${params.length}`);
    } else {
        const hasStart = req.query.startDate !== undefined && req.query.startDate !== '';
        const hasEnd = req.query.endDate !== undefined && req.query.endDate !== '';
        const startDate = hasStart ? String(req.query.startDate).trim() : null;
        const endDate = hasEnd ? String(req.query.endDate).trim() : null;
        if (startDate && !isValidDateStr(startDate)) {
            return res.status(400).json({ error: 'startDate must be a valid YYYY-MM-DD date' });
        }
        if (endDate && !isValidDateStr(endDate)) {
            return res.status(400).json({ error: 'endDate must be a valid YYYY-MM-DD date' });
        }
        if (startDate && endDate && endDate < startDate) {
            return res.status(400).json({ error: 'endDate cannot be before startDate' });
        }
        if (startDate) {
            params.push(startDate);
            clauses.push(`ce.event_date >= $${params.length}`);
        }
        if (endDate) {
            params.push(endDate);
            clauses.push(`ce.event_date <= $${params.length}`);
        }
    }

    if (req.query.eventType !== undefined && req.query.eventType !== '') {
        const et = String(req.query.eventType).trim().toUpperCase();
        if (!EVENT_TYPES.includes(et)) {
            return res.status(400).json({ error: `eventType must be one of ${EVENT_TYPES.join(', ')}` });
        }
        params.push(et);
        clauses.push(`ce.event_type = $${params.length}`);
    }

    const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
    const { rows } = await db.query(
        `${EVENT_SELECT}
         ${where}
         ORDER BY ce.event_date ASC, ce.is_all_day DESC, ce.start_time ASC NULLS FIRST, ce.created_at ASC`,
        params
    );
    res.json(rows.map(mapEvent));
});

// GET /api/calendar/:id — Visible to both ADMIN and EMPLOYEE
router.get('/:id', async (req, res) => {
    const evt = await fetchEventById(req.params.id);
    if (!evt) {
        return res.status(404).json({ error: 'Calendar event not found' });
    }
    res.json(evt);
});

// POST /api/calendar — Admin only
router.post('/', requireAdmin, async (req, res) => {
    try {
        const body = req.body || {};
        const title = String(body.title || '').trim();
        if (!title) {
            return res.status(400).json({ error: 'Event title is required' });
        }
        const eventDate = String(body.eventDate || '').trim();
        if (!isValidDateStr(eventDate)) {
            return res.status(400).json({ error: 'eventDate must be a valid YYYY-MM-DD date' });
        }
        const eventType = body.eventType !== undefined && body.eventType !== null && body.eventType !== ''
            ? String(body.eventType).trim().toUpperCase()
            : 'MEETING';
        if (!EVENT_TYPES.includes(eventType)) {
            return res.status(400).json({ error: `eventType must be one of ${EVENT_TYPES.join(', ')}` });
        }

        const isAllDay = Boolean(body.isAllDay);
        const startTime = isAllDay ? null : normalizeTime(body.startTime, 'startTime');
        const endTime = isAllDay ? null : normalizeTime(body.endTime, 'endTime');
        if (!isAllDay && endTime && !startTime) {
            return res.status(400).json({ error: 'startTime is required when endTime is provided' });
        }
        if (!isAllDay && startTime && endTime && endTime <= startTime) {
            return res.status(400).json({ error: 'endTime must be after startTime' });
        }

        const projectId = body.projectId ? String(body.projectId).trim() : null;
        await assertProjectExists(projectId);

        const id = newId();
        const description = body.description ? String(body.description).trim() : null;
        const location = body.location ? String(body.location).trim() : null;

        await db.query(
            `INSERT INTO calendar_events (id, title, description, event_date, start_time, end_time, is_all_day, event_type, location, project_id, created_by)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
            [id, title, description, eventDate, startTime, endTime, isAllDay, eventType, location, projectId, req.user.id]
        );

        const created = await fetchEventById(id);
        await writeAudit({
            req,
            module: 'SETTINGS',
            action: 'CREATE',
            target: { type: 'CALENDAR_EVENT', id: created.id, name: created.title },
            summary: `Scheduled ${created.eventType} "${created.title}" on ${created.eventDate}${created.startTime ? ` at ${created.startTime}` : ' (all day)'}`,
        });
        res.status(201).json(created);
    } catch (err) {
        if (err.code === '22P02' || err.code === '22007' || err.code === '22008' || err.code === '23503' || err.code === '23514') {
            return res.status(400).json({ error: 'Invalid calendar event field value' });
        }
        throw err;
    }
});

async function handleUpdateEvent(req, res) {
    try {
        const { rows: existingRows } = await db.query('SELECT * FROM calendar_events WHERE id = $1', [req.params.id]);
        if (existingRows.length === 0) {
            return res.status(404).json({ error: 'Calendar event not found' });
        }
        const existing = existingRows[0];
        const body = req.body || {};

        const title = body.title !== undefined ? String(body.title).trim() : existing.title;
        if (!title) {
            return res.status(400).json({ error: 'Event title cannot be empty' });
        }

        const eventDate = body.eventDate !== undefined ? String(body.eventDate || '').trim() : toDateStr(existing.event_date);
        if (!isValidDateStr(eventDate)) {
            return res.status(400).json({ error: 'eventDate must be a valid YYYY-MM-DD date' });
        }

        const eventType = body.eventType !== undefined
            ? String(body.eventType).trim().toUpperCase()
            : existing.event_type;
        if (!EVENT_TYPES.includes(eventType)) {
            return res.status(400).json({ error: `eventType must be one of ${EVENT_TYPES.join(', ')}` });
        }

        const isAllDay = body.isAllDay !== undefined ? Boolean(body.isAllDay) : Boolean(existing.is_all_day);
        const startTime = isAllDay
            ? null
            : (body.startTime !== undefined ? normalizeTime(body.startTime, 'startTime') : (existing.start_time ? String(existing.start_time).slice(0, 8) : null));
        const endTime = isAllDay
            ? null
            : (body.endTime !== undefined ? normalizeTime(body.endTime, 'endTime') : (existing.end_time ? String(existing.end_time).slice(0, 8) : null));

        if (!isAllDay && endTime && !startTime) {
            return res.status(400).json({ error: 'startTime is required when endTime is provided' });
        }
        if (!isAllDay && startTime && endTime && endTime <= startTime) {
            return res.status(400).json({ error: 'endTime must be after startTime' });
        }

        const projectId = body.projectId !== undefined
            ? (body.projectId ? String(body.projectId).trim() : null)
            : existing.project_id;
        await assertProjectExists(projectId);

        const description = body.description !== undefined
            ? (body.description ? String(body.description).trim() : null)
            : existing.description;
        const location = body.location !== undefined
            ? (body.location ? String(body.location).trim() : null)
            : existing.location;

        await db.query(
            `UPDATE calendar_events
             SET title = $2, description = $3, event_date = $4, start_time = $5, end_time = $6,
                 is_all_day = $7, event_type = $8, location = $9, project_id = $10, updated_at = NOW()
             WHERE id = $1`,
            [req.params.id, title, description, eventDate, startTime, endTime, isAllDay, eventType, location, projectId]
        );

        const updated = await fetchEventById(req.params.id);
        await writeAudit({
            req,
            module: 'SETTINGS',
            action: 'UPDATE',
            target: { type: 'CALENDAR_EVENT', id: updated.id, name: updated.title },
            summary: `Updated calendar event "${updated.title}" (${updated.eventDate})`,
        });
        res.json(updated);
    } catch (err) {
        if (err.code === '22P02' || err.code === '22007' || err.code === '22008' || err.code === '23503' || err.code === '23514') {
            return res.status(400).json({ error: 'Invalid calendar event field value' });
        }
        throw err;
    }
}

// PUT / PATCH /api/calendar/:id — Admin only
router.put('/:id', requireAdmin, handleUpdateEvent);
router.patch('/:id', requireAdmin, handleUpdateEvent);

// DELETE /api/calendar/:id — Admin only
router.delete('/:id', requireAdmin, async (req, res) => {
    const { rows } = await db.query('DELETE FROM calendar_events WHERE id = $1 RETURNING id, title, event_date', [req.params.id]);
    if (rows.length === 0) {
        return res.status(404).json({ error: 'Calendar event not found' });
    }
    await writeAudit({
        req,
        module: 'SETTINGS',
        action: 'DELETE',
        severity: 'WARNING',
        target: { type: 'CALENDAR_EVENT', id: rows[0].id, name: rows[0].title },
        summary: `Deleted calendar event "${rows[0].title}" (${toDateStr(rows[0].event_date)})`,
    });
    res.json({ success: true });
});

module.exports = router;
