const db = require('../db.cjs');
const emailService = require('./emailService.cjs');
const { createNotification } = require('./notifications.cjs');
const { writeAudit } = require('./audit.cjs');

const HOUR_MS = 3600000;
const DEFAULT_THRESHOLD_PCT = 80;

const ROLE_LABELS = {
    PROJECT_MANAGER: 'Project Manager',
    ENGINEER: 'Engineer',
    DRAFTER: 'Drafter',
    REVIEWER: 'Reviewer',
};

function entryMs(entry) {
    if (typeof entry.durationMs === 'number') return entry.durationMs;
    if (typeof entry.durationSeconds === 'number') return entry.durationSeconds * 1000;
    return (Number(entry.durationMinutes) || 0) * 60000;
}

function loggedHours(projectId) {
    return (db.data.entries || [])
        .filter(entry => entry.projectId === projectId)
        .reduce((total, entry) => total + entryMs(entry), 0) / HOUR_MS;
}

function thresholdPercent(project) {
    const configured = Number(project.alerts?.budgetThresholdPct);
    if (!Number.isFinite(configured) || configured <= 0) return DEFAULT_THRESHOLD_PCT;
    return Math.min(configured, 100);
}

// The admin who created the project owns the alert. Projects created before
// creators were recorded fall back to every active admin.
function alertRecipients(project) {
    const users = db.data.users || [];
    if (project.createdBy) {
        const creator = users.find(u => u.id === project.createdBy && u.status === 'ACTIVE');
        if (creator) return [creator];
    }
    return users.filter(u => u.role === 'ADMIN' && u.status === 'ACTIVE');
}

function notifyAssignment(project, userIds) {
    const roleByUser = new Map((project.teamMembers || []).map(m => [m.userId, m.role]));
    const uniqueIds = [...new Set(userIds)].filter(Boolean);
    let sent = 0;

    uniqueIds.forEach(userId => {
        const user = db.users.findById(userId);
        if (!user) return;
        const roleLabel = ROLE_LABELS[roleByUser.get(userId)];
        const message = roleLabel
            ? `You have been assigned to ${project.name} as ${roleLabel}.`
            : `You have been assigned to ${project.name}.`;
        createNotification({
            userId,
            title: project.name,
            message,
            type: 'TASK_ASSIGNMENT',
            template: emailService.taskAssignmentTemplate(user, project.name),
        });
        sent += 1;
    });

    return sent;
}

/**
 * Compare logged hours with the project estimate and notify the creator when
 * the configured threshold (and then the 100% mark) is crossed. Each level is
 * emailed once; dropping back below it re-arms the alert for a later crossing.
 */
function evaluateProjectThresholds(projectId, { req } = {}) {
    const project = (db.data.projects || []).find(p => p.id === projectId);
    if (!project) return null;

    const estimatedHours = Number(project.estimatedHours) || 0;
    if (estimatedHours <= 0) return null;

    const usedHours = loggedHours(project.id);
    const percent = (usedHours / estimatedHours) * 100;
    const threshold = thresholdPercent(project);
    const state = { ...(project.alertState || {}) };
    const now = new Date().toISOString();
    let stateChanged = false;

    if (percent < threshold) {
        if (state.thresholdNotifiedAt || state.exceededNotifiedAt) {
            project.alertState = {};
            stateChanged = true;
        }
        if (stateChanged) db.save();
        return { percent, threshold, kind: null };
    }

    if (percent < 100 && state.exceededNotifiedAt) {
        delete state.exceededNotifiedAt;
        stateChanged = true;
    }

    let kind = null;
    if (percent >= 100) {
        if (!state.exceededNotifiedAt) {
            state.exceededNotifiedAt = now;
            kind = 'exceeded';
        }
    } else if (!state.thresholdNotifiedAt) {
        state.thresholdNotifiedAt = now;
        kind = 'threshold';
    }
    // Jumping straight past 100% should not later trigger a duplicate 80% alert.
    if (!state.thresholdNotifiedAt) {
        state.thresholdNotifiedAt = now;
    }

    if (stateChanged || kind) {
        project.alertState = state;
        db.save();
    }
    if (!kind) return { percent, threshold, kind: null };

    const details = {
        usedHours,
        estimatedHours,
        percent,
        thresholdPercent: threshold,
        exceeded: kind === 'exceeded',
    };
    const title = kind === 'exceeded'
        ? `Project over estimate: ${project.name}`
        : `Project hours threshold: ${project.name}`;

    alertRecipients(project).forEach(admin => {
        createNotification({
            userId: admin.id,
            title,
            message: `${usedHours.toFixed(2)} h logged of ${estimatedHours.toFixed(2)} h estimated (${percent.toFixed(1)}%, threshold ${threshold}%).`,
            type: 'PROJECT_THRESHOLD',
            template: emailService.projectThresholdTemplate(admin, project, details),
        });
    });

    writeAudit({
        req,
        module: 'PROJECTS',
        action: 'ALERT',
        severity: kind === 'exceeded' ? 'CRITICAL' : 'WARNING',
        target: { type: 'PROJECT', id: project.id, name: project.name },
        summary: kind === 'exceeded'
            ? `${project.name} exceeded its estimate: ${usedHours.toFixed(2)} h of ${estimatedHours.toFixed(2)} h`
            : `${project.name} crossed ${threshold}% of its estimate: ${usedHours.toFixed(2)} h of ${estimatedHours.toFixed(2)} h`,
    });

    return { percent, threshold, kind };
}

module.exports = { evaluateProjectThresholds, notifyAssignment, loggedHours };
