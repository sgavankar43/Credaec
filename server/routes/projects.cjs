const express = require('express');
const { authenticate, requireAdmin } = require('../middleware/auth.cjs');
const { writeAudit } = require('../services/audit.cjs');
const { notifyAssignment, evaluateProjectThresholds } = require('../services/projectAlerts.cjs');
const router = express.Router();

router.use(authenticate);
const db = require('../db.cjs');

const isAdmin = req => req.user.role === 'ADMIN';

// Employees see project metadata but never internal budgets, cost rates or billing rates.
function sanitizeProject(project, admin) {
    if (admin) return project;
    const { budgetAmount, globalRate, monthlyHourCap, ...rest } = project;
    void budgetAmount;
    void globalRate;
    void monthlyHourCap;
    return {
        ...rest,
        teamMembers: (project.teamMembers || []).map(m => ({
            userId: m.userId,
            role: m.role,
            accessLevel: m.accessLevel,
        })),
        milestones: (project.milestones || []).map(m => ({
            id: m.id,
            name: m.name,
            estimatedHours: m.estimatedHours,
            deadline: m.deadline,
            status: m.status,
        })),
    };
}

const round2 = n => Math.round((Number(n) || 0) * 100) / 100;

const entryMs = entry => {
    if (typeof entry.durationMs === 'number') return entry.durationMs;
    if (typeof entry.durationSeconds === 'number') return entry.durationSeconds * 1000;
    return (Number(entry.durationMinutes) || 0) * 60000;
};

// Adds client name and live hours-to-date so project tables and reports don't show blanks.
function enrichProject(project, clientMap, hoursByProject) {
    const client = clientMap.get(project.clientId);
    const agg = hoursByProject.get(project.id) || { totalMs: 0, billableMs: 0 };
    const manager = (project.teamMembers || []).find(m => m.role === 'PROJECT_MANAGER');
    const managerUser = manager ? db.users.findById(manager.userId) : null;
    return {
        ...project,
        clientName: client ? client.name : '',
        clientCode: client ? (client.code || '') : '',
        managerName: managerUser ? managerUser.name : '',
        usedHours: round2(agg.totalMs / 3600000),
        billableHours: round2(agg.billableMs / 3600000),
    };
}

function buildProjectContext() {
    const clientMap = new Map((db.data.clients || []).map(c => [c.id, c]));
    const hoursByProject = new Map();
    (db.data.entries || []).forEach(entry => {
        const ms = entryMs(entry);
        const agg = hoursByProject.get(entry.projectId) || { totalMs: 0, billableMs: 0 };
        agg.totalMs += ms;
        if (entry.isBillable) agg.billableMs += ms;
        hoursByProject.set(entry.projectId, agg);
    });
    return { clientMap, hoursByProject };
}

// Get all projects
router.get('/', (req, res) => {
    const { clientMap, hoursByProject } = buildProjectContext();
    const projects = db.data.projects || [];
    res.json(projects.map(p => enrichProject(sanitizeProject(p, isAdmin(req)), clientMap, hoursByProject)));
});

// Get project by ID
router.get('/:id', (req, res) => {
    const project = (db.data.projects || []).find(p => p.id === req.params.id);
    if (!project) return res.status(404).json({ error: 'Project not found' });
    const { clientMap, hoursByProject } = buildProjectContext();
    res.json(enrichProject(sanitizeProject(project, isAdmin(req)), clientMap, hoursByProject));
});

// Create project (admin only)
router.post('/', requireAdmin, (req, res) => {
    const body = req.body || {};
    if (!body.name || !body.clientId) {
        return res.status(400).json({ error: 'name and clientId are required' });
    }
    if (!(db.data.clients || []).some(c => c.id === body.clientId)) {
        return res.status(400).json({ error: 'Unknown clientId' });
    }

    if (!db.data.projects) db.data.projects = [];
    const project = {
        id: `proj_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
        ...body,
        createdBy: req.user.id,
        createdByName: (db.users.findById(req.user.id) || {}).name || req.user.email,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
    };
    db.data.projects.push(project);
    db.save();

    notifyAssignment(project, (project.teamMembers || []).map(m => m.userId));

    writeAudit({
        req,
        module: 'PROJECTS',
        action: 'CREATE',
        target: { type: 'PROJECT', id: project.id, name: project.name },
        summary: `Created project ${project.name}`,
    });

    res.status(201).json(project);
});

// Update project (admin only)
router.put('/:id', requireAdmin, (req, res) => {
    const index = (db.data.projects || []).findIndex(p => p.id === req.params.id);
    if (index === -1) return res.status(404).json({ error: 'Project not found' });

    const body = req.body || {};
    if (body.name !== undefined && !body.name) {
        return res.status(400).json({ error: 'Project name cannot be empty' });
    }
    if (body.clientId !== undefined && !(db.data.clients || []).some(c => c.id === body.clientId)) {
        return res.status(400).json({ error: 'Unknown clientId' });
    }

    const existing = db.data.projects[index];
    const previousMemberIds = new Set((existing.teamMembers || []).map(m => m.userId).filter(Boolean));

    db.data.projects[index] = {
        ...existing,
        ...body,
        id: existing.id,
        createdBy: existing.createdBy || req.user.id,
        createdAt: existing.createdAt || new Date().toISOString(),
        updatedAt: new Date().toISOString(),
    };
    db.save();

    // Only members added by this update get a fresh assignment email.
    const updated = db.data.projects[index];
    const addedMembers = (updated.teamMembers || [])
        .filter(m => m.userId && !previousMemberIds.has(m.userId));
    if (addedMembers.length > 0) {
        notifyAssignment(updated, addedMembers.map(m => m.userId));
    }
    evaluateProjectThresholds(updated.id, { req });

    writeAudit({
        req,
        module: 'PROJECTS',
        action: 'UPDATE',
        target: { type: 'PROJECT', id: db.data.projects[index].id, name: db.data.projects[index].name },
        summary: `Updated project ${db.data.projects[index].name}`,
    });

    res.json(db.data.projects[index]);
});

// Delete project (admin only)
router.delete('/:id', requireAdmin, (req, res) => {
    const project = (db.data.projects || []).find(p => p.id === req.params.id);
    if (!project) return res.status(404).json({ error: 'Project not found' });

    db.data.projects = db.data.projects.filter(p => p.id !== req.params.id);
    db.save();

    writeAudit({
        req,
        module: 'PROJECTS',
        action: 'DELETE',
        severity: 'WARNING',
        target: { type: 'PROJECT', id: project.id, name: project.name },
        summary: `Deleted project ${project.name}`,
    });

    res.json({ success: true });
});

module.exports = router;
