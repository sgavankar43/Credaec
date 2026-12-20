const express = require('express');
const { authenticate, requireAdmin } = require('../middleware/auth.cjs');
const { writeAudit } = require('../services/audit.cjs');
const pmsService = require('../services/pmsService.cjs');

const router = express.Router();
router.use(authenticate);

const isAdmin = req => req.user.role === 'ADMIN';

// GET /api/projects — Admins see all projects + financials; Employees see ONLY assigned projects & personal compensation
router.get('/', async (req, res) => {
    if (isAdmin(req) && req.query.scope !== 'employee') {
        const projects = await pmsService.listProjects();
        return res.json(projects);
    }
    const assigned = await pmsService.getEmployeeProjects(req.user.id);
    return res.json(assigned);
});

// GET /api/projects/:projectId/team-payouts — Unified contributor + payout merge (Admin only)
router.get('/:projectId/team-payouts', requireAdmin, async (req, res) => {
    const result = await pmsService.getProjectTeamAndPayouts(req.params.projectId);
    if (!result) {
        return res.status(404).json({ error: 'Project not found' });
    }
    res.json(result);
});

// GET /api/projects/:projectId/change-requests — List CRs for project
router.get('/:projectId/change-requests', requireAdmin, async (req, res) => {
    const project = await pmsService.getProjectById(req.params.projectId);
    if (!project) {
        return res.status(404).json({ error: 'Project not found' });
    }
    const crs = await pmsService.listChangeRequests(req.params.projectId);
    res.json(crs);
});

// POST /api/projects/:projectId/change-requests — Create last-minute client change
router.post('/:projectId/change-requests', requireAdmin, async (req, res) => {
    try {
        const created = await pmsService.createChangeRequest(req.params.projectId, req.body || {});
        await writeAudit({
            req,
            module: 'PROJECTS',
            action: 'CREATE',
            target: { type: 'CHANGE_REQUEST', id: created.id, name: created.title },
            summary: `Added ${created.isBillable ? 'billable' : 'unbilled'} change request "${created.title}" on project ${req.params.projectId}`,
        });
        res.status(201).json(created);
    } catch (err) {
        if (err.code === '22P02' || err.code === '23514') {
            return res.status(400).json({ error: 'Invalid change request field value' });
        }
        throw err;
    }
});

// POST /api/projects/:projectId/assignments — Assign core member with fixed Project Base Pay + PayoutLedger
router.post('/:projectId/assignments', requireAdmin, async (req, res) => {
    try {
        const assignment = await pmsService.assignProjectMember(req.params.projectId, req.body || {});
        await writeAudit({
            req,
            module: 'PROJECTS',
            action: 'CREATE',
            target: { type: 'PROJECT_ASSIGNMENT', id: assignment.id, name: `${assignment.fullName} · ${assignment.assignedRole}` },
            summary: `Assigned ${assignment.fullName} to project ${req.params.projectId} with base pay ${assignment.fixedPayAmount}`,
        });
        res.status(201).json(assignment);
    } catch (err) {
        if (err.code === '23505') {
            return res.status(409).json({ error: 'Employee is already assigned as a core member of this project' });
        }
        if (err.code === '22P02' || err.code === '23514') {
            return res.status(400).json({ error: 'Invalid assignment field value' });
        }
        throw err;
    }
});

// PATCH /api/projects/:projectId/assignments/:assignmentId — Update fixed pay / hours / payout status
router.patch('/:projectId/assignments/:assignmentId', requireAdmin, async (req, res) => {
    try {
        const updated = await pmsService.updateProjectAssignment(req.params.projectId, req.params.assignmentId, req.body || {});
        if (!updated) {
            return res.status(404).json({ error: 'Assignment not found' });
        }
        await writeAudit({
            req,
            module: 'PAYOUTS',
            action: 'UPDATE',
            target: { type: 'PROJECT_ASSIGNMENT', id: updated.id, name: updated.fullName },
            summary: `Updated assignment for ${updated.fullName} (Base Pay: ${updated.fixedPayAmount}, Status: ${updated.payoutStatus})`,
        });
        res.json(updated);
    } catch (err) {
        if (err.code === '22P02' || err.code === '23514') {
            return res.status(400).json({ error: 'Invalid assignment field value' });
        }
        throw err;
    }
});

// DELETE /api/projects/:projectId/assignments/:assignmentId
router.delete('/:projectId/assignments/:assignmentId', requireAdmin, async (req, res) => {
    const removed = await pmsService.removeProjectAssignment(req.params.projectId, req.params.assignmentId);
    if (!removed) {
        return res.status(404).json({ error: 'Assignment not found' });
    }
    res.json({ success: true });
});

// GET /api/projects/:id — Single project details (Admin: full; Employee: assigned workspace only)
router.get('/:id', async (req, res) => {
    if (isAdmin(req) && req.query.scope !== 'employee') {
        const project = await pmsService.getProjectById(req.params.id);
        if (!project) return res.status(404).json({ error: 'Project not found' });
        return res.json(project);
    }
    const workspace = await pmsService.getEmployeeProjectWorkspace(req.params.id, req.user.id);
    if (!workspace) {
        return res.status(404).json({ error: 'Project not found or not assigned to you' });
    }
    return res.json(workspace);
});

// POST /api/projects — Manual Project Setup (cost + FX lock + optional initial core assignments)
router.post('/', requireAdmin, async (req, res) => {
    try {
        const created = await pmsService.createProjectWithManualSetup(req.body || {}, req.user.id);
        await writeAudit({
            req,
            module: 'PROJECTS',
            action: 'CREATE',
            target: { type: 'PROJECT', id: created.id, name: created.title },
            summary: `Created project ${created.projectCode} (${created.title}) with locked revenue ${created.baseRevenueLocked}`,
        });
        res.status(201).json(created);
    } catch (err) {
        if (err.code === '23505') {
            const msg = String(err.constraint || '').includes('project_assignments')
                ? 'Duplicate employee in initial project assignments'
                : 'Project code already exists';
            return res.status(409).json({ error: msg });
        }
        if (err.code === '22P02' || err.code === '22007' || err.code === '23514') {
            return res.status(400).json({ error: 'Invalid project field value or date format' });
        }
        throw err;
    }
});

// PUT /api/projects/:id
router.put('/:id', requireAdmin, async (req, res) => {
    try {
        const updated = await pmsService.updateProject(req.params.id, req.body || {});
        if (!updated) return res.status(404).json({ error: 'Project not found' });
        await writeAudit({
            req,
            module: 'PROJECTS',
            action: 'UPDATE',
            target: { type: 'PROJECT', id: updated.id, name: updated.title },
            summary: `Updated project ${updated.projectCode} (${updated.title})`,
        });
        res.json(updated);
    } catch (err) {
        if (err.code === '23505') {
            return res.status(409).json({ error: 'Project code already exists' });
        }
        if (err.code === '22P02' || err.code === '22007' || err.code === '23503' || err.code === '23514') {
            return res.status(400).json({ error: 'Invalid project field value or date format' });
        }
        throw err;
    }
});

// DELETE /api/projects/:id
router.delete('/:id', requireAdmin, async (req, res) => {
    try {
        const deleted = await pmsService.deleteProject(req.params.id);
        if (!deleted) return res.status(404).json({ error: 'Project not found' });
    } catch (err) {
        if (err.code === '23503') {
            return res.status(409).json({ error: 'Cannot delete project with immutable payout ledger entries. Mark it COMPLETED or CANCELLED instead.' });
        }
        throw err;
    }
    await writeAudit({
        req,
        module: 'PROJECTS',
        action: 'DELETE',
        severity: 'WARNING',
        target: { type: 'PROJECT', id: req.params.id, name: req.params.id },
        summary: `Deleted project ${req.params.id}`,
    });
    res.json({ success: true });
});

module.exports = router;
