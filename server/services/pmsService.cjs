const crypto = require('crypto');
const db = require('../db.cjs');
const emailService = require('./emailService.cjs');
const { createNotification } = require('./notifications.cjs');

const PROJECT_STATUSES = ['PLANNING', 'ACTIVE', 'ON_HOLD', 'COMPLETED', 'CANCELLED'];
const PAY_MODELS = ['FLAT', 'HOURLY'];
const WORK_TYPES = ['BASELINE', 'CHANGE_REQUEST', 'OTHER'];
const WORK_CATEGORIES = ['BILLABLE', 'NON_BILLABLE'];
const TIME_LOG_STATUSES = ['DRAFT', 'SUBMITTED', 'APPROVED', 'REJECTED', 'LOCKED'];
const PAYOUT_STATUSES = ['PENDING', 'APPROVED', 'PAID'];

function normalizeWorkCategory(input = {}, fallbackBillable = true) {
    if (input.workCategory !== undefined && input.workCategory !== null && input.workCategory !== '') {
        const cat = String(input.workCategory).trim().toUpperCase();
        if (!WORK_CATEGORIES.includes(cat)) {
            const err = new Error('workCategory must be BILLABLE or NON_BILLABLE');
            err.status = 400;
            throw err;
        }
        return { workCategory: cat, isBillable: cat === 'BILLABLE' };
    }
    if (input.isBillable !== undefined && input.isBillable !== null) {
        const billable = Boolean(input.isBillable);
        return { workCategory: billable ? 'BILLABLE' : 'NON_BILLABLE', isBillable: billable };
    }
    const billable = Boolean(fallbackBillable);
    return { workCategory: billable ? 'BILLABLE' : 'NON_BILLABLE', isBillable: billable };
}
const PAYOUT_STATUS_RANK = { PENDING: 0, APPROVED: 1, PAID: 2 };

function assertValidPayoutTransition(currentStatus, nextStatus) {
    if (!PAYOUT_STATUSES.includes(nextStatus)) {
        const err = new Error('payoutStatus must be PENDING, APPROVED, or PAID');
        err.status = 400;
        throw err;
    }
    if (PAYOUT_STATUS_RANK[nextStatus] < PAYOUT_STATUS_RANK[currentStatus]) {
        const err = new Error(`Cannot regress payout status from ${currentStatus} to ${nextStatus}`);
        err.status = 409;
        throw err;
    }
}

const round2 = n => Math.round((Number(n) || 0) * 100) / 100;
const round4 = n => Math.round((Number(n) || 0) * 10000) / 10000;
const toNum = v => Number(v || 0);
const toIso = v => (v instanceof Date ? v.toISOString() : (v ?? null));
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
const isValidDateStr = v => {
    if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
    const [y, m, d] = v.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d));
    return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
};
const toCents = v => {
    const str = String(v ?? '0').trim();
    if (!/^-?\d+(\.\d+)?$/.test(str)) return 0n;
    const neg = str.startsWith('-');
    const unsigned = neg ? str.slice(1) : str;
    const [whole, frac = ''] = unsigned.split('.');
    const padded = (frac + '00').slice(0, 2);
    const cents = BigInt(whole) * 100n + BigInt(padded);
    return neg ? -cents : cents;
};
const fromCents = c => {
    const neg = c < 0n;
    const abs = neg ? -c : c;
    return Number(`${neg ? '-' : ''}${abs / 100n}.${String(abs % 100n).padStart(2, '0')}`);
};
const divRound2 = (num, den, multiplier = 1n) => {
    if (den === 0n) return 0;
    const scaled = num * multiplier * 100n;
    const neg = (scaled < 0n) !== (den < 0n);
    const absN = scaled < 0n ? -scaled : scaled;
    const absD = den < 0n ? -den : den;
    const q = (2n * absN + absD) / (2n * absD);
    return fromCents(neg ? -q : q);
};
const newId = prefix => `${prefix}_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;

function mapClient(r) {
    const mapped = {
        id: r.id,
        clientName: r.client_name,
        companyName: r.company_name || r.client_name,
        country: r.country,
        defaultCurrency: r.default_currency,
        email: r.email || '',
        phone: r.phone || '',
        status: r.status,
        projectsCount: r.projects_count !== undefined ? Number(r.projects_count) : undefined,
        createdAt: toIso(r.created_at),
        updatedAt: toIso(r.updated_at),
    };
    if (r.total_revenue_base !== undefined) {
        const totalRevenueBase = round2(r.total_revenue_base);
        const totalPayouts = round2(r.total_payouts);
        const netProfit = round2(totalRevenueBase - totalPayouts);
        mapped.totalRevenueBase = totalRevenueBase;
        mapped.totalPayouts = totalPayouts;
        mapped.netProfit = netProfit;
        mapped.marginPercent = totalRevenueBase > 0 ? round2((netProfit / totalRevenueBase) * 100) : 0;
        mapped.activeProjectsCount = Number(r.active_projects_count || 0);
    }
    return mapped;
}

function mapProject(r) {
    return {
        id: r.id,
        projectCode: r.project_code,
        title: r.title,
        clientId: r.client_id,
        clientName: r.client_name || undefined,
        clientCountry: r.client_country || undefined,
        currencyCode: r.currency_code,
        estimatedHours: toNum(r.estimated_hours),
        hourlyClientRate: toNum(r.hourly_client_rate),
        manualProjectCost: toNum(r.manual_project_cost),
        manualExchangeRate: toNum(r.manual_exchange_rate),
        baseRevenueLocked: toNum(r.base_revenue_locked),
        status: r.status,
        startDate: toDateStr(r.start_date),
        endDate: toDateStr(r.end_date),
        description: r.description || '',
        createdBy: r.created_by,
        createdAt: toIso(r.created_at),
        updatedAt: toIso(r.updated_at),
    };
}

function mapAssignment(r) {
    return {
        id: r.id,
        projectId: r.project_id,
        employeeId: r.employee_id,
        employeeCode: r.employee_code,
        fullName: r.full_name,
        designation: r.designation || '',
        department: r.department || '',
        assignedRole: r.assigned_role,
        allocatedHours: toNum(r.allocated_hours),
        fixedPayAmount: toNum(r.fixed_pay_amount),
        payoutStatus: r.payout_status,
        assignedAt: toIso(r.assigned_at),
    };
}

function mapChangeRequest(r) {
    return {
        id: r.id,
        projectId: r.project_id,
        title: r.title,
        description: r.description || '',
        isBillable: Boolean(r.is_billable),
        clientExtraFee: toNum(r.client_extra_fee),
        extraRevenueBase: toNum(r.extra_revenue_base),
        status: r.status,
        requestedAt: toIso(r.requested_at),
        completedAt: toIso(r.completed_at),
    };
}

function mapCrAssignment(r) {
    return {
        id: r.id,
        changeRequestId: r.change_request_id,
        employeeId: r.employee_id,
        employeeCode: r.employee_code,
        fullName: r.full_name,
        payModel: r.pay_model,
        hoursWorked: toNum(r.hours_worked),
        rateOrFlatFee: toNum(r.rate_or_flat_fee),
        extraPayAmount: toNum(r.extra_pay_amount),
        payoutStatus: r.payout_status,
        assignedAt: toIso(r.assigned_at),
    };
}

function mapTimeLog(r) {
    const isBillable = r.is_billable !== undefined ? Boolean(r.is_billable) : r.work_category !== 'NON_BILLABLE';
    const isOtherProject = !r.project_id;
    return {
        id: r.id,
        projectId: r.project_id || null,
        projectTitle: r.project_title || (isOtherProject ? 'Other' : r.project_id),
        projectCode: r.project_code || '',
        clientId: r.client_id || null,
        clientName: r.client_name || null,
        employeeId: r.employee_id,
        employeeCode: r.employee_code,
        employeeName: r.employee_name,
        changeRequestId: r.change_request_id || null,
        changeRequestTitle: r.change_request_title || null,
        taskCategoryId: r.task_category_id || null,
        taskCategoryName: r.task_category_name || null,
        workType: r.work_type,
        workCategory: r.work_category || (isBillable ? 'BILLABLE' : 'NON_BILLABLE'),
        isBillable,
        hoursLogged: toNum(r.hours_logged),
        durationMs: Number(r.duration_ms || 0),
        loggedDate: toDateStr(r.logged_date),
        startTime: toIso(r.start_time),
        endTime: toIso(r.end_time),
        notes: r.notes || '',
        source: r.source,
        verificationMode: r.verification_mode || (r.source === 'TIMER' ? 'AUTO_VERIFIED' : 'REQUIRES_APPROVAL'),
        status: r.status || 'APPROVED',
        submittedAt: toIso(r.submitted_at),
        approvedBy: r.approved_by || null,
        approvedByName: r.approved_by_name || null,
        approvedAt: toIso(r.approved_at),
        rejectedReason: r.rejected_reason || null,
        lockedAt: toIso(r.locked_at),
        createdAt: toIso(r.created_at),
        updatedAt: toIso(r.updated_at || r.created_at),
    };
}

async function notifyEmployeeAssignment(employeeId, projectTitle, detailMessage) {
    try {
        const { rows } = await db.query('SELECT id, name, email FROM users WHERE id = $1', [employeeId]);
        const user = rows[0];
        if (!user) return;
        await createNotification({
            userId: employeeId,
            title: projectTitle,
            message: detailMessage,
            type: 'TASK_ASSIGNMENT',
            template: emailService.taskAssignmentTemplate(user, projectTitle),
        });
    } catch {
        // Notification failure must not break core transaction
    }
}

// ---------------------------------------------------------------------------
// Clients
// ---------------------------------------------------------------------------

const CLIENT_ROLLUP_SELECT = `
    SELECT c.*,
           COUNT(DISTINCT p.id)::int AS projects_count,
           COUNT(DISTINCT p.id) FILTER (WHERE p.status = 'ACTIVE')::int AS active_projects_count,
           COALESCE(SUM(p.base_revenue_locked), 0) +
           COALESCE((
               SELECT SUM(cr.extra_revenue_base)
               FROM change_requests cr
               JOIN projects p2 ON p2.id = cr.project_id
               WHERE p2.client_id = c.id AND cr.is_billable = TRUE
           ), 0) AS total_revenue_base,
           COALESCE((
               SELECT SUM(pa.fixed_pay_amount)
               FROM project_assignments pa
               JOIN projects p2 ON p2.id = pa.project_id
               WHERE p2.client_id = c.id
           ), 0) +
           COALESCE((
               SELECT SUM(cra.extra_pay_amount)
               FROM change_request_assignments cra
               JOIN change_requests cr ON cr.id = cra.change_request_id
               JOIN projects p2 ON p2.id = cr.project_id
               WHERE p2.client_id = c.id
           ), 0) AS total_payouts
    FROM clients c
    LEFT JOIN projects p ON p.client_id = c.id
`;

function parseNonNegativeNumber(value, fieldName, fallback = 0, decimals = 2) {
    if (value === undefined || value === null || value === '') return fallback;
    const num = Number(value);
    if (!Number.isFinite(num) || num < 0) {
        const err = new Error(`${fieldName} must be a non-negative number`);
        err.status = 400;
        throw err;
    }
    return decimals === 4 ? round4(num) : round2(num);
}

function parsePositiveNumber(value, fieldName, fallback = 1, decimals = 4) {
    if (value === undefined || value === null || value === '') return fallback;
    const num = Number(value);
    if (!Number.isFinite(num) || num <= 0) {
        const err = new Error(`${fieldName} must be greater than 0`);
        err.status = 400;
        throw err;
    }
    return decimals === 4 ? round4(num) : round2(num);
}

async function createClient(input) {
    const clientName = String(input.clientName || '').trim();
    if (!clientName) {
        const err = new Error('clientName is required');
        err.status = 400;
        throw err;
    }

    const id = newId('client');
    const companyName = input.companyName ? String(input.companyName).trim() : clientName;
    const country = String(input.country || 'United States').trim();
    const defaultCurrency = String(input.defaultCurrency || 'USD').trim().toUpperCase();
    const email = input.email ? String(input.email).trim() : null;
    const phone = input.phone ? String(input.phone).trim() : null;
    const status = input.status === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE';

    const { rows } = await db.query(
        `INSERT INTO clients (id, client_name, company_name, country, default_currency, email, phone, status)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         RETURNING *`,
        [id, clientName, companyName, country, defaultCurrency, email, phone, status]
    );
    return mapClient({
        ...rows[0],
        projects_count: 0,
        active_projects_count: 0,
        total_revenue_base: 0,
        total_payouts: 0,
    });
}

async function listClients(search = '') {
    const q = String(search || '').trim();
    const { rows } = await db.query(
        `${CLIENT_ROLLUP_SELECT}
         WHERE ($1 = '' OR c.client_name ILIKE $2 OR c.company_name ILIKE $2 OR c.country ILIKE $2)
         GROUP BY c.id
         ORDER BY c.client_name ASC`,
        [q, `%${q}%`]
    );
    return rows.map(mapClient);
}

async function getClientById(id) {
    const { rows } = await db.query(
        `${CLIENT_ROLLUP_SELECT}
         WHERE c.id = $1
         GROUP BY c.id`,
        [id]
    );
    return rows[0] ? mapClient(rows[0]) : null;
}

async function updateClient(id, updates) {
    const existing = await getClientById(id);
    if (!existing) return null;

    if (updates.clientName !== undefined && !String(updates.clientName).trim()) {
        const err = new Error('clientName cannot be empty');
        err.status = 400;
        throw err;
    }

    const clientName = updates.clientName !== undefined ? String(updates.clientName).trim() : existing.clientName;
    const companyName = updates.companyName !== undefined ? String(updates.companyName).trim() : existing.companyName;
    const country = updates.country !== undefined ? String(updates.country).trim() : existing.country;
    const defaultCurrency = updates.defaultCurrency !== undefined ? String(updates.defaultCurrency).trim().toUpperCase() : existing.defaultCurrency;
    const email = updates.email !== undefined ? (updates.email ? String(updates.email).trim() : null) : (existing.email || null);
    const phone = updates.phone !== undefined ? (updates.phone ? String(updates.phone).trim() : null) : (existing.phone || null);
    const status = updates.status !== undefined ? (updates.status === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE') : existing.status;

    await db.query(
        `UPDATE clients
         SET client_name = $2, company_name = $3, country = $4, default_currency = $5,
             email = $6, phone = $7, status = $8, updated_at = NOW()
         WHERE id = $1`,
        [id, clientName, companyName, country, defaultCurrency, email, phone, status]
    );
    return getClientById(id);
}

async function deleteClient(id) {
    const { rows } = await db.query('DELETE FROM clients WHERE id = $1 RETURNING id', [id]);
    return rows.length > 0;
}

async function getClientProjectsWithMetrics(clientId) {
    const client = await getClientById(clientId);
    if (!client) return null;

    const { rows: projRows } = await db.query(
        `SELECT p.*,
                c.client_name,
                c.country AS client_country,
                COALESCE((SELECT SUM(pa.fixed_pay_amount) FROM project_assignments pa WHERE pa.project_id = p.id), 0) AS base_payouts,
                COALESCE((SELECT SUM(cr.extra_revenue_base) FROM change_requests cr WHERE cr.project_id = p.id AND cr.is_billable = TRUE), 0) AS cr_revenue_base,
                COALESCE((SELECT SUM(cra.extra_pay_amount)
                          FROM change_request_assignments cra
                          JOIN change_requests cr ON cr.id = cra.change_request_id
                          WHERE cr.project_id = p.id), 0) AS cr_payouts,
                COALESCE((SELECT SUM(tl.hours_logged) FROM time_logs tl WHERE tl.project_id = p.id AND tl.status IN ('APPROVED', 'LOCKED')), 0) AS hours_logged
         FROM projects p
         JOIN clients c ON c.id = p.client_id
         WHERE p.client_id = $1
         ORDER BY p.start_date DESC, p.created_at DESC`,
        [clientId]
    );

    const projects = projRows.map(r => {
        const base = mapProject(r);
        const basePayouts = toNum(r.base_payouts);
        const crRevenueBase = toNum(r.cr_revenue_base);
        const crPayouts = toNum(r.cr_payouts);
        const totalRevenueBase = round2(base.baseRevenueLocked + crRevenueBase);
        const totalPayouts = round2(basePayouts + crPayouts);
        const netProfit = round2(totalRevenueBase - totalPayouts);
        const marginPercent = totalRevenueBase > 0 ? round2((netProfit / totalRevenueBase) * 100) : 0;
        return {
            ...base,
            crRevenueBase,
            totalRevenueBase,
            basePayouts,
            crPayouts,
            totalPayouts,
            netProfit,
            marginPercent,
            hoursLogged: toNum(r.hours_logged),
        };
    });

    const baseRevenueLocked = round2(projects.reduce((s, p) => s + p.baseRevenueLocked, 0));
    const crRevenueBase = round2(projects.reduce((s, p) => s + p.crRevenueBase, 0));
    const totalRevenue = round2(baseRevenueLocked + crRevenueBase);
    const basePayouts = round2(projects.reduce((s, p) => s + p.basePayouts, 0));
    const crPayouts = round2(projects.reduce((s, p) => s + p.crPayouts, 0));
    const totalPayouts = round2(basePayouts + crPayouts);
    const netProfit = round2(totalRevenue - totalPayouts);
    const marginPercent = totalRevenue > 0 ? round2((netProfit / totalRevenue) * 100) : 0;
    const hoursLogged = round2(projects.reduce((s, p) => s + p.hoursLogged, 0));
    const activeProjectsCount = projects.filter(p => p.status === 'ACTIVE').length;

    return {
        client,
        summary: {
            projectsCount: projects.length,
            activeProjectsCount,
            baseRevenueLocked,
            crRevenueBase,
            totalRevenueBase: totalRevenue,
            basePayouts,
            crPayouts,
            totalPayouts,
            netProfit,
            marginPercent,
            hoursLogged,
        },
        projects,
    };
}

// ---------------------------------------------------------------------------
// Phase 1 & 2: Manual Project Setup & Fixed Core Team Pay
// ---------------------------------------------------------------------------

async function createProjectWithManualSetup(input, createdBy) {
    const title = String(input.title || '').trim();
    const clientId = String(input.clientId || '').trim();
    const projectCode = String(input.projectCode || '').trim() || `PRJ-${Date.now().toString().slice(-6)}`;

    const startDate = String(input.startDate || '').trim();
    const endDate = input.endDate !== undefined && input.endDate !== null && String(input.endDate).trim() !== ''
        ? String(input.endDate).trim()
        : null;

    if (!title || !clientId || !startDate) {
        const err = new Error('clientId, title, and startDate are required');
        err.status = 400;
        throw err;
    }
    if (!isValidDateStr(startDate)) {
        const err = new Error('startDate must be a valid YYYY-MM-DD date');
        err.status = 400;
        throw err;
    }
    if (endDate !== null) {
        if (!isValidDateStr(endDate)) {
            const err = new Error('endDate must be a valid YYYY-MM-DD date');
            err.status = 400;
            throw err;
        }
        if (endDate < startDate) {
            const err = new Error('endDate cannot be before startDate');
            err.status = 400;
            throw err;
        }
    }

    if (input.status !== undefined && !PROJECT_STATUSES.includes(input.status)) {
        const err = new Error('Invalid project status');
        err.status = 400;
        throw err;
    }

    const status = input.status !== undefined ? input.status : 'PLANNING';
    const currencyCode = String(input.currencyCode || 'USD').trim().toUpperCase();
    const estimatedHours = parseNonNegativeNumber(input.estimatedHours, 'estimatedHours', 0, 2);
    const hourlyClientRate = parseNonNegativeNumber(input.hourlyClientRate, 'hourlyClientRate', 0, 2);
    const manualProjectCost = parseNonNegativeNumber(input.manualProjectCost, 'manualProjectCost', 0, 2);
    const manualExchangeRate = parsePositiveNumber(input.manualExchangeRate, 'manualExchangeRate', 1, 4);

    const projectId = newId('proj');
    const assignedEmployeesToNotify = [];

    const created = await db.withTransaction(async (client) => {
        const clientRes = await client.query('SELECT id, client_name, country FROM clients WHERE id = $1', [clientId]);
        if (clientRes.rows.length === 0) {
            const err = new Error('Unknown clientId');
            err.status = 400;
            throw err;
        }

        const { rows: projRows } = await client.query(
            `INSERT INTO projects (
                id, project_code, title, client_id, currency_code,
                estimated_hours, hourly_client_rate, manual_project_cost, manual_exchange_rate, base_revenue_locked,
                status, start_date, end_date, description, created_by
             )
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8::numeric(14,2), $9::numeric(12,4), ROUND($8::numeric(14,2) * $9::numeric(12,4), 2), $10, $11, $12, $13, $14)
             RETURNING *`,
            [
                projectId,
                projectCode,
                title,
                clientId,
                currencyCode,
                estimatedHours,
                hourlyClientRate,
                manualProjectCost,
                manualExchangeRate,
                status,
                startDate,
                endDate,
                input.description ? String(input.description).trim() : null,
                createdBy || null,
            ]
        );

        const initialAssignments = Array.isArray(input.assignments) ? input.assignments : [];
        const seenEmployees = new Set();
        for (const item of initialAssignments) {
            if (!item || !item.employeeId) continue;
            const empId = String(item.employeeId).trim();
            if (seenEmployees.has(empId)) {
                const err = new Error(`Duplicate employeeId ${empId} in initial assignments`);
                err.status = 409;
                throw err;
            }
            seenEmployees.add(empId);

            const empRes = await client.query('SELECT id FROM users WHERE id = $1', [empId]);
            if (empRes.rows.length === 0) {
                const err = new Error(`Unknown employeeId ${empId}`);
                err.status = 400;
                throw err;
            }

            const assignId = newId('pa');
            const ledgerId = newId('led');
            const fixedPay = parseNonNegativeNumber(item.fixedPayAmount, 'fixedPayAmount', 0, 2);
            const allocatedHours = parseNonNegativeNumber(item.allocatedHours, 'allocatedHours', 0, 2);
            const assignedRole = String(item.assignedRole || 'ENGINEER').trim();
            if (!assignedRole) {
                const err = new Error('assignedRole cannot be empty');
                err.status = 400;
                throw err;
            }

            await client.query(
                `INSERT INTO project_assignments (id, project_id, employee_id, assigned_role, allocated_hours, fixed_pay_amount, payout_status)
                 VALUES ($1, $2, $3, $4, $5, $6, 'PENDING')`,
                [assignId, projectId, empId, assignedRole, allocatedHours, fixedPay]
            );
            await client.query(
                `INSERT INTO payout_ledger (id, employee_id, project_id, assignment_id, payout_type, amount_base, status)
                 VALUES ($1, $2, $3, $4, 'PROJECT_BASE_PAY', $5, 'PENDING')`,
                [ledgerId, empId, projectId, assignId, fixedPay]
            );
            assignedEmployeesToNotify.push({ employeeId: empId, role: assignedRole });
        }

        return mapProject({
            ...projRows[0],
            client_name: clientRes.rows[0].client_name,
            client_country: clientRes.rows[0].country,
        });
    });

    for (const item of assignedEmployeesToNotify) {
        notifyEmployeeAssignment(
            item.employeeId,
            created.title,
            `You have been assigned to ${created.title} (${created.projectCode}) as ${item.role}.`
        );
    }

    return created;
}

async function listProjects() {
    const { rows } = await db.query(
        `SELECT p.*,
                c.client_name,
                c.country AS client_country,
                COALESCE((SELECT COUNT(*) FROM project_assignments pa WHERE pa.project_id = p.id), 0)::int AS core_team_count,
                COALESCE((SELECT COUNT(*) FROM change_requests cr WHERE cr.project_id = p.id), 0)::int AS cr_count,
                COALESCE((SELECT SUM(cr.extra_revenue_base) FROM change_requests cr WHERE cr.project_id = p.id AND cr.is_billable = TRUE), 0) AS cr_revenue_base,
                COALESCE((SELECT SUM(pa.fixed_pay_amount) FROM project_assignments pa WHERE pa.project_id = p.id), 0) AS base_payouts,
                COALESCE((SELECT SUM(cra.extra_pay_amount)
                          FROM change_request_assignments cra
                          JOIN change_requests cr ON cr.id = cra.change_request_id
                          WHERE cr.project_id = p.id), 0) AS cr_payouts,
                COALESCE((SELECT SUM(tl.hours_logged) FROM time_logs tl WHERE tl.project_id = p.id AND tl.status IN ('APPROVED', 'LOCKED')), 0) AS hours_logged
         FROM projects p
         JOIN clients c ON c.id = p.client_id
         ORDER BY p.created_at DESC`
    );

    return rows.map(r => {
        const proj = mapProject(r);
        const crRevenueBase = toNum(r.cr_revenue_base);
        const totalRevenueBase = round2(proj.baseRevenueLocked + crRevenueBase);
        const totalPayouts = round2(toNum(r.base_payouts) + toNum(r.cr_payouts));
        const netProfit = round2(totalRevenueBase - totalPayouts);
        return {
            ...proj,
            coreTeamCount: r.core_team_count,
            crCount: r.cr_count,
            crRevenueBase,
            totalRevenueBase,
            totalPayouts,
            netProfit,
            marginPercent: totalRevenueBase > 0 ? round2((netProfit / totalRevenueBase) * 100) : 0,
            hoursLogged: toNum(r.hours_logged),
        };
    });
}

async function getProjectById(id) {
    const { rows } = await db.query(
        `SELECT p.*, c.client_name, c.country AS client_country
         FROM projects p
         JOIN clients c ON c.id = p.client_id
         WHERE p.id = $1`,
        [id]
    );
    return rows[0] ? mapProject(rows[0]) : null;
}

async function updateProject(id, updates) {
    const existing = await getProjectById(id);
    if (!existing) return null;

    const lockedFinancialFields = [
        ['currencyCode', existing.currencyCode, value => String(value).trim().toUpperCase()],
        ['manualProjectCost', existing.manualProjectCost, round2],
        ['manualExchangeRate', existing.manualExchangeRate, round4],
        ['baseRevenueLocked', existing.baseRevenueLocked, round2],
    ];
    for (const [field, lockedValue, normalize] of lockedFinancialFields) {
        if (updates[field] !== undefined && normalize(updates[field]) !== lockedValue) {
            const err = new Error(`${field} is locked after project setup; create a change request to adjust contract revenue`);
            err.status = 409;
            throw err;
        }
    }

    if (updates.status !== undefined && !PROJECT_STATUSES.includes(updates.status)) {
        const err = new Error('Invalid project status');
        err.status = 400;
        throw err;
    }

    const title = updates.title !== undefined ? String(updates.title).trim() : existing.title;
    const projectCode = updates.projectCode !== undefined ? String(updates.projectCode).trim() : existing.projectCode;
    const clientId = updates.clientId !== undefined ? String(updates.clientId).trim() : existing.clientId;
    if (!title || !projectCode || !clientId) {
        const err = new Error('clientId, projectCode, and title cannot be empty');
        err.status = 400;
        throw err;
    }
    if (clientId !== existing.clientId) {
        const clientRes = await db.query('SELECT id FROM clients WHERE id = $1', [clientId]);
        if (clientRes.rows.length === 0) {
            const err = new Error('Unknown clientId');
            err.status = 400;
            throw err;
        }
    }

    const currencyCode = existing.currencyCode;
    const estimatedHours = updates.estimatedHours !== undefined
        ? parseNonNegativeNumber(updates.estimatedHours, 'estimatedHours', 0, 2)
        : existing.estimatedHours;
    const hourlyClientRate = updates.hourlyClientRate !== undefined
        ? parseNonNegativeNumber(updates.hourlyClientRate, 'hourlyClientRate', 0, 2)
        : existing.hourlyClientRate;
    const status = updates.status !== undefined ? updates.status : existing.status;
    const startDate = updates.startDate !== undefined ? String(updates.startDate || '').trim() : existing.startDate;
    if (!startDate || !isValidDateStr(startDate)) {
        const err = new Error('startDate must be a valid YYYY-MM-DD date');
        err.status = 400;
        throw err;
    }
    const endDate = updates.endDate !== undefined
        ? (updates.endDate !== null && String(updates.endDate).trim() !== '' ? String(updates.endDate).trim() : null)
        : existing.endDate;
    if (endDate !== null) {
        if (!isValidDateStr(endDate)) {
            const err = new Error('endDate must be a valid YYYY-MM-DD date');
            err.status = 400;
            throw err;
        }
        if (endDate < startDate) {
            const err = new Error('endDate cannot be before startDate');
            err.status = 400;
            throw err;
        }
    }
    const description = updates.description !== undefined ? (updates.description || null) : (existing.description || null);

    const { rows } = await db.query(
        `UPDATE projects
         SET project_code = $2, title = $3, client_id = $4, currency_code = $5,
             estimated_hours = $6, hourly_client_rate = $7, status = $8,
             start_date = $9, end_date = $10, description = $11, updated_at = NOW()
         WHERE id = $1
         RETURNING *`,
        [id, projectCode, title, clientId, currencyCode, estimatedHours, hourlyClientRate, status, startDate, endDate, description]
    );
    return getProjectById(rows[0].id);
}

async function deleteProject(id) {
    const { rows } = await db.query('DELETE FROM projects WHERE id = $1 RETURNING id', [id]);
    return rows.length > 0;
}

async function assignProjectMember(projectId, input) {
    const employeeId = String(input.employeeId || '').trim();
    const assignedRole = input.assignedRole === undefined || input.assignedRole === null
        ? 'ENGINEER'
        : String(input.assignedRole).trim();
    const allocatedHours = parseNonNegativeNumber(input.allocatedHours, 'allocatedHours', 0, 2);
    const fixedPayAmount = parseNonNegativeNumber(input.fixedPayAmount, 'fixedPayAmount', 0, 2);

    if (!employeeId) {
        const err = new Error('employeeId is required');
        err.status = 400;
        throw err;
    }
    if (!assignedRole) {
        const err = new Error('assignedRole cannot be empty');
        err.status = 400;
        throw err;
    }

    let projectTitle = '';
    const assignId = newId('pa');
    const ledgerId = newId('led');

    const created = await db.withTransaction(async (client) => {
        const projRes = await client.query('SELECT id, title FROM projects WHERE id = $1', [projectId]);
        if (projRes.rows.length === 0) {
            const err = new Error('Project not found');
            err.status = 404;
            throw err;
        }
        projectTitle = projRes.rows[0].title;

        const empRes = await client.query('SELECT id, employee_code, name, designation, department FROM users WHERE id = $1', [employeeId]);
        if (empRes.rows.length === 0) {
            const err = new Error('Employee not found');
            err.status = 404;
            throw err;
        }

        const { rows } = await client.query(
            `INSERT INTO project_assignments (id, project_id, employee_id, assigned_role, allocated_hours, fixed_pay_amount, payout_status)
             VALUES ($1, $2, $3, $4, $5::numeric(10,2), $6::numeric(14,2), 'PENDING')
             RETURNING *`,
            [assignId, projectId, employeeId, assignedRole, allocatedHours, fixedPayAmount]
        );

        await client.query(
            `INSERT INTO payout_ledger (id, employee_id, project_id, assignment_id, payout_type, amount_base, status)
             VALUES ($1, $2, $3, $4, 'PROJECT_BASE_PAY', $5::numeric(14,2), 'PENDING')`,
            [ledgerId, employeeId, projectId, assignId, fixedPayAmount]
        );

        return mapAssignment({
            ...rows[0],
            employee_code: empRes.rows[0].employee_code,
            full_name: empRes.rows[0].name,
            designation: empRes.rows[0].designation,
            department: empRes.rows[0].department,
        });
    });

    notifyEmployeeAssignment(
        employeeId,
        projectTitle,
        `You have been assigned to ${projectTitle} as ${assignedRole}.`
    );

    return created;
}

async function updateProjectAssignment(projectId, assignmentId, updates) {
    if (updates.payoutStatus !== undefined && !PAYOUT_STATUSES.includes(updates.payoutStatus)) {
        const err = new Error('payoutStatus must be PENDING, APPROVED, or PAID');
        err.status = 400;
        throw err;
    }

    return db.withTransaction(async (client) => {
        const { rows: existingRows } = await client.query(
            `SELECT pa.*, u.employee_code, u.name AS full_name, u.designation, u.department
             FROM project_assignments pa
             JOIN users u ON u.id = pa.employee_id
             WHERE pa.id = $1 AND pa.project_id = $2
             FOR UPDATE OF pa`,
            [assignmentId, projectId]
        );
        if (existingRows.length === 0) return null;

        const existing = existingRows[0];
        const assignedRole = updates.assignedRole !== undefined ? String(updates.assignedRole).trim() : existing.assigned_role;
        if (!assignedRole) {
            const err = new Error('assignedRole cannot be empty');
            err.status = 400;
            throw err;
        }
        const allocatedHours = updates.allocatedHours !== undefined
            ? parseNonNegativeNumber(updates.allocatedHours, 'allocatedHours', 0, 2)
            : toNum(existing.allocated_hours);
        const existingFixedPay = toNum(existing.fixed_pay_amount);
        const fixedPayAmount = updates.fixedPayAmount !== undefined
            ? parseNonNegativeNumber(updates.fixedPayAmount, 'fixedPayAmount', 0, 2)
            : existingFixedPay;
        const payoutStatus = updates.payoutStatus !== undefined ? updates.payoutStatus : existing.payout_status;

        assertValidPayoutTransition(existing.payout_status, payoutStatus);

        if (existing.payout_status === 'PAID' && fixedPayAmount !== existingFixedPay) {
            const err = new Error('Cannot modify fixedPayAmount after payout is marked PAID');
            err.status = 409;
            throw err;
        }

        const { rows } = await client.query(
            `UPDATE project_assignments
             SET assigned_role = $3, allocated_hours = $4::numeric(10,2), fixed_pay_amount = $5::numeric(14,2), payout_status = $6
             WHERE id = $1 AND project_id = $2
             RETURNING *`,
            [assignmentId, projectId, assignedRole, allocatedHours, fixedPayAmount, payoutStatus]
        );

        const ledgerRes = await client.query(
            `UPDATE payout_ledger
             SET amount_base = $2::numeric(14,2),
                 status = $3,
                 approved_at = CASE WHEN $3 IN ('APPROVED', 'PAID') AND approved_at IS NULL THEN NOW() ELSE approved_at END,
                 paid_at = CASE WHEN $3 = 'PAID' AND paid_at IS NULL THEN NOW() ELSE paid_at END
             WHERE assignment_id = $1 AND payout_type = 'PROJECT_BASE_PAY'`,
            [assignmentId, fixedPayAmount, payoutStatus]
        );
        if (ledgerRes.rowCount !== 1) {
            throw new Error('Payout ledger entry missing or inconsistent for project assignment');
        }

        return mapAssignment({
            ...rows[0],
            employee_code: existing.employee_code,
            full_name: existing.full_name,
            designation: existing.designation,
            department: existing.department,
        });
    });
}

async function removeProjectAssignment(projectId, assignmentId) {
    return db.withTransaction(async (client) => {
        const { rows } = await client.query(
            'SELECT id, payout_status FROM project_assignments WHERE id = $1 AND project_id = $2 FOR UPDATE',
            [assignmentId, projectId]
        );
        if (rows.length === 0) return null;
        if (rows[0].payout_status === 'PAID') {
            const err = new Error('Cannot remove an assignment that has already been paid');
            err.status = 409;
            throw err;
        }
        await client.query(
            `DELETE FROM payout_ledger WHERE assignment_id = $1 AND payout_type = 'PROJECT_BASE_PAY'`,
            [assignmentId]
        );
        await client.query('DELETE FROM project_assignments WHERE id = $1', [assignmentId]);
        return true;
    });
}

// ---------------------------------------------------------------------------
// Phase 3: Last-Minute Client Changes & Differential Pay
// ---------------------------------------------------------------------------

async function createChangeRequest(projectId, input) {
    const title = String(input.title || '').trim();
    if (!title) {
        const err = new Error('Change request title is required');
        err.status = 400;
        throw err;
    }
    if (input.status !== undefined && !PROJECT_STATUSES.includes(input.status)) {
        const err = new Error('Invalid status');
        err.status = 400;
        throw err;
    }

    const isBillable = input.isBillable !== undefined ? Boolean(input.isBillable) : true;
    const clientExtraFee = isBillable
        ? parseNonNegativeNumber(input.clientExtraFee, 'clientExtraFee', 0, 2)
        : 0;
    const status = input.status !== undefined ? input.status : 'ACTIVE';
    const id = newId('cr');

    return db.withTransaction(async (client) => {
        const { rows } = await client.query(
            `INSERT INTO change_requests (id, project_id, title, description, is_billable, client_extra_fee, extra_revenue_base, status)
             SELECT $1, p.id, $3, $4, $5, $6::numeric(14,2),
                    CASE WHEN $5 THEN ROUND($6::numeric(14,2) * p.manual_exchange_rate, 2) ELSE 0::numeric(14,2) END,
                    $7
             FROM projects p
             WHERE p.id = $2
             RETURNING *`,
            [id, projectId, title, input.description ? String(input.description).trim() : null, isBillable, clientExtraFee, status]
        );
        if (rows.length === 0) {
            const err = new Error('Project not found');
            err.status = 404;
            throw err;
        }
        return { ...mapChangeRequest(rows[0]), assigneeCount: 0, totalVariablePayout: 0, assignments: [] };
    });
}

async function listChangeRequests(projectId) {
    const { rows: crRows } = await db.query(
        `SELECT cr.*,
                COUNT(cra.id)::int AS assignee_count,
                COALESCE(SUM(cra.extra_pay_amount), 0)::numeric(14,2) AS total_variable_payout
         FROM change_requests cr
         LEFT JOIN change_request_assignments cra ON cra.change_request_id = cr.id
         WHERE cr.project_id = $1
         GROUP BY cr.id
         ORDER BY cr.requested_at DESC`,
        [projectId]
    );
    const { rows: assignRows } = await db.query(
        `SELECT cra.*, u.employee_code, u.name AS full_name
         FROM change_request_assignments cra
         JOIN change_requests cr ON cr.id = cra.change_request_id
         JOIN users u ON u.id = cra.employee_id
         WHERE cr.project_id = $1
         ORDER BY cra.assigned_at ASC`,
        [projectId]
    );

    const byCr = new Map();
    assignRows.forEach(r => {
        const mapped = mapCrAssignment(r);
        if (!byCr.has(mapped.changeRequestId)) byCr.set(mapped.changeRequestId, []);
        byCr.get(mapped.changeRequestId).push(mapped);
    });

    return crRows.map(cr => ({
        ...mapChangeRequest(cr),
        assigneeCount: Number(cr.assignee_count || 0),
        totalVariablePayout: toNum(cr.total_variable_payout),
        assignments: byCr.get(cr.id) || [],
    }));
}

async function updateChangeRequest(crId, updates) {
    if (updates.status !== undefined && !PROJECT_STATUSES.includes(updates.status)) {
        const err = new Error('Invalid status');
        err.status = 400;
        throw err;
    }

    return db.withTransaction(async (client) => {
        const { rows: existingRows } = await client.query(
            `SELECT cr.*, p.manual_exchange_rate
             FROM change_requests cr
             JOIN projects p ON p.id = cr.project_id
             WHERE cr.id = $1
             FOR UPDATE OF cr`,
            [crId]
        );
        if (existingRows.length === 0) return null;
        const existing = existingRows[0];

        const title = updates.title !== undefined ? String(updates.title).trim() : existing.title;
        if (!title) {
            const err = new Error('Change request title cannot be empty');
            err.status = 400;
            throw err;
        }
        const description = updates.description !== undefined ? (updates.description || null) : existing.description;
        const isBillable = updates.isBillable !== undefined ? Boolean(updates.isBillable) : Boolean(existing.is_billable);
        const clientExtraFee = isBillable
            ? (updates.clientExtraFee !== undefined
                ? parseNonNegativeNumber(updates.clientExtraFee, 'clientExtraFee', 0, 2)
                : toNum(existing.client_extra_fee))
            : 0;
        const status = updates.status !== undefined ? updates.status : existing.status;
        const completedAt = status === 'COMPLETED' && !existing.completed_at ? new Date().toISOString() : existing.completed_at;

        const { rows } = await client.query(
            `UPDATE change_requests
             SET title = $2, description = $3, is_billable = $4, client_extra_fee = $5::numeric(14,2),
                 extra_revenue_base = CASE WHEN $4 THEN ROUND($5::numeric(14,2) * $8::numeric(12,4), 2) ELSE 0::numeric(14,2) END,
                 status = $6, completed_at = $7
             WHERE id = $1
             RETURNING *`,
            [crId, title, description, isBillable, clientExtraFee, status, completedAt, existing.manual_exchange_rate]
        );
        return mapChangeRequest(rows[0]);
    });
}

async function assignEmployeeToChangeRequest(crId, input) {
    const employeeId = String(input.employeeId || '').trim();
    if (!employeeId) {
        const err = new Error('employeeId is required');
        err.status = 400;
        throw err;
    }
    if (input.payModel !== undefined && !PAY_MODELS.includes(input.payModel)) {
        const err = new Error('payModel must be FLAT or HOURLY');
        err.status = 400;
        throw err;
    }
    const payModel = input.payModel !== undefined ? input.payModel : 'FLAT';
    const hoursWorked = parseNonNegativeNumber(input.hoursWorked, 'hoursWorked', 0, 2);
    const rateOrFlatFee = parseNonNegativeNumber(input.rateOrFlatFee, 'rateOrFlatFee', 0, 2);

    const assignId = newId('cra');
    const ledgerId = newId('led');
    let notifyTitle = '';

    const created = await db.withTransaction(async (client) => {
        const crRes = await client.query(
            `SELECT cr.id, cr.project_id, cr.title AS cr_title, p.title AS project_title
             FROM change_requests cr
             JOIN projects p ON p.id = cr.project_id
             WHERE cr.id = $1`,
            [crId]
        );
        if (crRes.rows.length === 0) {
            const err = new Error('Change request not found');
            err.status = 404;
            throw err;
        }
        const cr = crRes.rows[0];
        notifyTitle = `${cr.project_title} · ${cr.cr_title}`;

        const empRes = await client.query('SELECT id, employee_code, name FROM users WHERE id = $1', [employeeId]);
        if (empRes.rows.length === 0) {
            const err = new Error('Employee not found');
            err.status = 404;
            throw err;
        }

        const { rows } = await client.query(
            `INSERT INTO change_request_assignments (id, change_request_id, employee_id, pay_model, hours_worked, rate_or_flat_fee, extra_pay_amount, payout_status)
             VALUES ($1, $2, $3, $4, $5::numeric(10,2), $6::numeric(14,2),
                     CASE WHEN $4 = 'HOURLY' THEN ROUND($5::numeric(10,2) * $6::numeric(14,2), 2) ELSE ROUND($6::numeric(14,2), 2) END,
                     'PENDING')
             RETURNING *`,
            [assignId, crId, employeeId, payModel, hoursWorked, rateOrFlatFee]
        );

        await client.query(
            `INSERT INTO payout_ledger (id, employee_id, project_id, change_request_id, cr_assignment_id, payout_type, amount_base, status)
             VALUES ($1, $2, $3, $4, $5, 'LAST_MINUTE_CHANGE_PAY', $6::numeric(14,2), 'PENDING')`,
            [ledgerId, employeeId, cr.project_id, cr.id, assignId, rows[0].extra_pay_amount]
        );

        return mapCrAssignment({
            ...rows[0],
            employee_code: empRes.rows[0].employee_code,
            full_name: empRes.rows[0].name,
        });
    });

    notifyEmployeeAssignment(
        employeeId,
        notifyTitle,
        `You have been assigned to a last-minute change request: ${notifyTitle}.`
    );

    return created;
}

async function updateChangeRequestAssignment(crId, assignmentId, updates) {
    if (updates.payoutStatus !== undefined && !PAYOUT_STATUSES.includes(updates.payoutStatus)) {
        const err = new Error('payoutStatus must be PENDING, APPROVED, or PAID');
        err.status = 400;
        throw err;
    }
    if (updates.payModel !== undefined && !PAY_MODELS.includes(updates.payModel)) {
        const err = new Error('payModel must be FLAT or HOURLY');
        err.status = 400;
        throw err;
    }

    return db.withTransaction(async (client) => {
        const { rows: existingRows } = await client.query(
            `SELECT cra.*, u.employee_code, u.name AS full_name
             FROM change_request_assignments cra
             JOIN users u ON u.id = cra.employee_id
             WHERE cra.id = $1 AND cra.change_request_id = $2
             FOR UPDATE OF cra`,
            [assignmentId, crId]
        );
        if (existingRows.length === 0) return null;
        const existing = existingRows[0];

        const payModel = updates.payModel !== undefined ? updates.payModel : existing.pay_model;
        const hoursWorked = updates.hoursWorked !== undefined
            ? parseNonNegativeNumber(updates.hoursWorked, 'hoursWorked', 0, 2)
            : toNum(existing.hours_worked);
        const rateOrFlatFee = updates.rateOrFlatFee !== undefined
            ? parseNonNegativeNumber(updates.rateOrFlatFee, 'rateOrFlatFee', 0, 2)
            : toNum(existing.rate_or_flat_fee);
        const payoutStatus = updates.payoutStatus !== undefined ? updates.payoutStatus : existing.payout_status;

        assertValidPayoutTransition(existing.payout_status, payoutStatus);

        const { rows } = await client.query(
            `UPDATE change_request_assignments
             SET pay_model = $3,
                 hours_worked = $4::numeric(10,2),
                 rate_or_flat_fee = $5::numeric(14,2),
                 extra_pay_amount = CASE WHEN $3 = 'HOURLY' THEN ROUND($4::numeric(10,2) * $5::numeric(14,2), 2) ELSE ROUND($5::numeric(14,2), 2) END,
                 payout_status = $6
             WHERE id = $1 AND change_request_id = $2
             RETURNING *`,
            [assignmentId, crId, payModel, hoursWorked, rateOrFlatFee, payoutStatus]
        );

        if (existing.payout_status === 'PAID' && rows[0].extra_pay_amount !== existing.extra_pay_amount) {
            const err = new Error('Cannot modify differential payout amount after payout is marked PAID');
            err.status = 409;
            throw err;
        }

        const ledgerRes = await client.query(
            `UPDATE payout_ledger
             SET amount_base = $2::numeric(14,2),
                 status = $3,
                 approved_at = CASE WHEN $3 IN ('APPROVED', 'PAID') AND approved_at IS NULL THEN NOW() ELSE approved_at END,
                 paid_at = CASE WHEN $3 = 'PAID' AND paid_at IS NULL THEN NOW() ELSE paid_at END
             WHERE cr_assignment_id = $1 AND payout_type = 'LAST_MINUTE_CHANGE_PAY'`,
            [assignmentId, rows[0].extra_pay_amount, payoutStatus]
        );
        if (ledgerRes.rowCount !== 1) {
            throw new Error('Payout ledger entry missing or inconsistent for change request assignment');
        }

        return mapCrAssignment({
            ...rows[0],
            employee_code: existing.employee_code,
            full_name: existing.full_name,
        });
    });
}

// ---------------------------------------------------------------------------
// Phase 4: Unified Project View (Core Fixed Pay + Last-Minute Change Pay)
// ---------------------------------------------------------------------------

async function getProjectTeamAndPayouts(projectId) {
    const project = await getProjectById(projectId);
    if (!project) return null;

    const [clientRes, assignRes, crAssignRes, timeLogRes, summaryRes] = await Promise.all([
        db.query('SELECT * FROM clients WHERE id = $1', [project.clientId]),
        db.query(
            `SELECT pa.*, u.employee_code, u.name AS full_name, u.designation, u.department
             FROM project_assignments pa
             JOIN users u ON u.id = pa.employee_id
             WHERE pa.project_id = $1
             ORDER BY pa.assigned_at ASC`,
            [projectId]
        ),
        db.query(
            `SELECT cra.*, cr.title AS change_title, u.employee_code, u.name AS full_name, u.designation
             FROM change_request_assignments cra
             JOIN change_requests cr ON cr.id = cra.change_request_id
             JOIN users u ON u.id = cra.employee_id
             WHERE cr.project_id = $1
             ORDER BY cra.assigned_at ASC`,
            [projectId]
        ),
        db.query("SELECT * FROM time_logs WHERE project_id = $1 AND status IN ('APPROVED', 'LOCKED')", [projectId]),
        db.query(
            `WITH totals AS (
                 SELECT p.base_revenue_locked::numeric(14,2) AS base_revenue_locked,
                        COALESCE((
                            SELECT SUM(cr.extra_revenue_base)
                            FROM change_requests cr
                            WHERE cr.project_id = p.id AND cr.is_billable = TRUE
                        ), 0)::numeric(14,2) AS total_cr_revenue,
                        COALESCE((
                            SELECT SUM(pa.fixed_pay_amount)
                            FROM project_assignments pa
                            WHERE pa.project_id = p.id
                        ), 0)::numeric(14,2) +
                        COALESCE((
                            SELECT SUM(cra.extra_pay_amount)
                            FROM change_request_assignments cra
                            JOIN change_requests cr ON cr.id = cra.change_request_id
                            WHERE cr.project_id = p.id
                        ), 0)::numeric(14,2) AS total_team_payout
                 FROM projects p
                 WHERE p.id = $1
             )
             SELECT base_revenue_locked,
                    total_cr_revenue,
                    (base_revenue_locked + total_cr_revenue)::numeric(14,2) AS total_project_revenue,
                    total_team_payout,
                    ((base_revenue_locked + total_cr_revenue) - total_team_payout)::numeric(14,2) AS net_profit,
                    CASE WHEN (base_revenue_locked + total_cr_revenue) > 0
                         THEN ROUND((((base_revenue_locked + total_cr_revenue) - total_team_payout) / (base_revenue_locked + total_cr_revenue)) * 100, 2)
                         ELSE 0::numeric(14,2)
                    END AS margin_percent
             FROM totals`,
            [projectId]
        ),
    ]);

    const contributorMap = new Map();

    // 1. Seed core project team (Fixed Pay)
    for (const assign of assignRes.rows) {
        const basePayCents = toCents(assign.fixed_pay_amount);
        contributorMap.set(assign.employee_id, {
            employeeId: assign.employee_id,
            employeeCode: assign.employee_code,
            fullName: assign.full_name,
            designation: assign.designation || '',
            assignmentId: assign.id,
            assignedRole: assign.assigned_role,
            allocatedHours: toNum(assign.allocated_hours),
            basePayoutStatus: assign.payout_status,
            involvement: 'CORE_ONLY',
            _baseHoursCents: 0n,
            _crHoursCents: 0n,
            _basePayCents: basePayCents,
            _crPayCents: 0n,
            changeBreakdown: [],
        });
    }

    // 2. Merge last-minute change request assignees (Variable Pay)
    for (const crAssign of crAssignRes.rows) {
        const extraPayCents = toCents(crAssign.extra_pay_amount);
        const crDetail = {
            assignmentId: crAssign.id,
            changeRequestId: crAssign.change_request_id,
            changeTitle: crAssign.change_title,
            payModel: crAssign.pay_model,
            hoursWorked: toNum(crAssign.hours_worked),
            rateOrFlatFee: toNum(crAssign.rate_or_flat_fee),
            extraPayAmount: fromCents(extraPayCents),
            payoutStatus: crAssign.payout_status,
        };
        const existing = contributorMap.get(crAssign.employee_id);
        if (existing) {
            existing.involvement = 'CORE_AND_VARIABLE';
            existing._crPayCents += extraPayCents;
            existing.changeBreakdown.push(crDetail);
        } else {
            contributorMap.set(crAssign.employee_id, {
                employeeId: crAssign.employee_id,
                employeeCode: crAssign.employee_code,
                fullName: crAssign.full_name,
                designation: crAssign.designation || '',
                assignmentId: null,
                assignedRole: 'CHANGE_SPECIALIST',
                allocatedHours: 0,
                basePayoutStatus: null,
                involvement: 'VARIABLE_ONLY',
                _baseHoursCents: 0n,
                _crHoursCents: 0n,
                _basePayCents: 0n,
                _crPayCents: extraPayCents,
                changeBreakdown: [crDetail],
            });
        }
    }

    // 3. Attach logged hours (BASELINE vs CHANGE_REQUEST)
    for (const log of timeLogRes.rows) {
        const row = contributorMap.get(log.employee_id);
        if (!row) continue;
        const hrsCents = toCents(log.hours_logged);
        if (log.work_type === 'BASELINE') {
            row._baseHoursCents += hrsCents;
        } else {
            row._crHoursCents += hrsCents;
        }
    }

    const contributors = Array.from(contributorMap.values()).map(r => {
        const totalPayCents = r._basePayCents + r._crPayCents;
        return {
            employeeId: r.employeeId,
            employeeCode: r.employeeCode,
            fullName: r.fullName,
            designation: r.designation,
            assignmentId: r.assignmentId,
            assignedRole: r.assignedRole,
            allocatedHours: r.allocatedHours,
            basePayoutStatus: r.basePayoutStatus,
            involvement: r.involvement,
            baseHours: fromCents(r._baseHoursCents),
            changeRequestHours: fromCents(r._crHoursCents),
            projectBasePay: fromCents(r._basePayCents),
            lastMinuteChangePay: fromCents(r._crPayCents),
            totalPaid: fromCents(totalPayCents),
            changeBreakdown: r.changeBreakdown,
        };
    });

    const s = summaryRes.rows[0];
    return {
        projectId: project.id,
        projectCode: project.projectCode,
        title: project.title,
        status: project.status,
        startDate: project.startDate,
        endDate: project.endDate,
        estimatedHours: project.estimatedHours,
        hourlyClientRate: project.hourlyClientRate,
        manualProjectCost: project.manualProjectCost,
        description: project.description,
        client: clientRes.rows[0] ? mapClient(clientRes.rows[0]) : null,
        financialSummary: {
            currencyCode: project.currencyCode,
            manualExchangeRate: project.manualExchangeRate,
            baseRevenueLocked: toNum(s.base_revenue_locked),
            totalCrRevenue: toNum(s.total_cr_revenue),
            totalProjectRevenue: toNum(s.total_project_revenue),
            totalTeamPayout: toNum(s.total_team_payout),
            netProfit: toNum(s.net_profit),
            marginPercent: toNum(s.margin_percent),
        },
        contributors,
    };
}

// ---------------------------------------------------------------------------
// Employee-Scoped Views & Time Logs
// ---------------------------------------------------------------------------

async function getEmployeeProjectAccess(projectId, employeeId) {
    const [coreRes, crRes] = await Promise.all([
        db.query('SELECT * FROM project_assignments WHERE project_id = $1 AND employee_id = $2', [projectId, employeeId]),
        db.query(
            `SELECT cra.*, cr.title AS change_title, cr.status AS cr_status, cr.description AS cr_description
             FROM change_request_assignments cra
             JOIN change_requests cr ON cr.id = cra.change_request_id
             WHERE cr.project_id = $1 AND cra.employee_id = $2`,
            [projectId, employeeId]
        ),
    ]);
    return {
        coreAssignment: coreRes.rows[0] || null,
        crAssignments: crRes.rows,
        hasAccess: coreRes.rows.length > 0 || crRes.rows.length > 0,
    };
}

async function getEmployeeProjects(employeeId) {
    const { rows } = await db.query(
        `SELECT DISTINCT p.*, c.client_name,
                pa.id AS core_assignment_id, pa.assigned_role, pa.allocated_hours, pa.fixed_pay_amount, pa.payout_status AS base_payout_status,
                COALESCE((SELECT SUM(cra.extra_pay_amount)
                          FROM change_request_assignments cra
                          JOIN change_requests cr ON cr.id = cra.change_request_id
                          WHERE cr.project_id = p.id AND cra.employee_id = $1), 0) AS cr_pay_earned,
                COALESCE((SELECT COUNT(*)
                          FROM change_request_assignments cra
                          JOIN change_requests cr ON cr.id = cra.change_request_id
                          WHERE cr.project_id = p.id AND cra.employee_id = $1), 0)::int AS cr_count,
                COALESCE((SELECT SUM(tl.hours_logged) FROM time_logs tl WHERE tl.project_id = p.id AND tl.employee_id = $1 AND tl.work_type = 'BASELINE' AND tl.status IN ('APPROVED', 'LOCKED')), 0) AS base_hours,
                COALESCE((SELECT SUM(tl.hours_logged) FROM time_logs tl WHERE tl.project_id = p.id AND tl.employee_id = $1 AND tl.work_type = 'CHANGE_REQUEST' AND tl.status IN ('APPROVED', 'LOCKED')), 0) AS cr_hours
         FROM projects p
         JOIN clients c ON c.id = p.client_id
         LEFT JOIN project_assignments pa ON pa.project_id = p.id AND pa.employee_id = $1
         WHERE pa.id IS NOT NULL
            OR EXISTS (
                SELECT 1 FROM change_request_assignments cra
                JOIN change_requests cr ON cr.id = cra.change_request_id
                WHERE cr.project_id = p.id AND cra.employee_id = $1
            )
         ORDER BY p.start_date DESC, p.created_at DESC`,
        [employeeId]
    );

    return rows.map(r => {
        const hasCore = Boolean(r.core_assignment_id);
        const crCount = r.cr_count || 0;
        const involvement = hasCore && crCount > 0 ? 'CORE_AND_VARIABLE' : hasCore ? 'CORE_ONLY' : 'VARIABLE_ONLY';
        const basePay = hasCore ? toNum(r.fixed_pay_amount) : 0;
        const crPay = toNum(r.cr_pay_earned);
        return {
            id: r.id,
            projectCode: r.project_code,
            title: r.title,
            clientId: r.client_id,
            clientName: r.client_name,
            status: r.status,
            startDate: toDateStr(r.start_date),
            endDate: toDateStr(r.end_date),
            description: r.description || '',
            involvement,
            assignedRole: r.assigned_role || 'CHANGE_SPECIALIST',
            allocatedHours: hasCore ? toNum(r.allocated_hours) : 0,
            projectBasePay: basePay,
            basePayoutStatus: r.base_payout_status || null,
            lastMinuteChangePay: crPay,
            totalCompensation: round2(basePay + crPay),
            baseHoursLogged: toNum(r.base_hours),
            crHoursLogged: toNum(r.cr_hours),
            crAssignedCount: crCount,
        };
    });
}

async function getEmployeeProjectWorkspace(projectId, employeeId) {
    const access = await getEmployeeProjectAccess(projectId, employeeId);
    if (!access.hasAccess) return null;

    const proj = await getProjectById(projectId);
    if (!proj) return null;

    const logs = await listTimeLogs({ projectId, employeeId });
    const approvedLogs = logs.filter(l => l.status === 'APPROVED' || l.status === 'LOCKED');
    const baseHoursLogged = round2(approvedLogs.filter(l => l.workType === 'BASELINE').reduce((s, l) => s + l.hoursLogged, 0));
    const crHoursLogged = round2(approvedLogs.filter(l => l.workType === 'CHANGE_REQUEST').reduce((s, l) => s + l.hoursLogged, 0));
    const projectBasePay = access.coreAssignment ? toNum(access.coreAssignment.fixed_pay_amount) : 0;
    const crAssignments = access.crAssignments.map(r => ({
        id: r.id,
        changeRequestId: r.change_request_id,
        title: r.change_title,
        description: r.cr_description || '',
        status: r.cr_status,
        payModel: r.pay_model,
        hoursWorked: toNum(r.hours_worked),
        rateOrFlatFee: toNum(r.rate_or_flat_fee),
        extraPayAmount: toNum(r.extra_pay_amount),
        payoutStatus: r.payout_status,
    }));
    const lastMinuteChangePay = round2(crAssignments.reduce((s, c) => s + c.extraPayAmount, 0));

    return {
        project: {
            id: proj.id,
            projectCode: proj.projectCode,
            title: proj.title,
            clientName: proj.clientName,
            status: proj.status,
            startDate: proj.startDate,
            endDate: proj.endDate,
            description: proj.description,
        },
        involvement: access.coreAssignment && crAssignments.length > 0
            ? 'CORE_AND_VARIABLE'
            : access.coreAssignment ? 'CORE_ONLY' : 'VARIABLE_ONLY',
        coreAssignment: access.coreAssignment ? {
            id: access.coreAssignment.id,
            assignedRole: access.coreAssignment.assigned_role,
            allocatedHours: toNum(access.coreAssignment.allocated_hours),
            fixedPayAmount: projectBasePay,
            payoutStatus: access.coreAssignment.payout_status,
        } : null,
        crAssignments,
        compensation: {
            projectBasePay,
            lastMinuteChangePay,
            totalCompensation: round2(projectBasePay + lastMinuteChangePay),
        },
        hours: {
            allocatedBaseHours: access.coreAssignment ? toNum(access.coreAssignment.allocated_hours) : 0,
            baseHoursLogged,
            crHoursLogged,
            totalHoursLogged: round2(baseHoursLogged + crHoursLogged),
        },
        timeLogs: logs,
    };
}

async function createTimeLog(input, requestingUser) {
    const rawProjectId = input.projectId !== undefined && input.projectId !== null
        ? String(input.projectId).trim()
        : '';
    const projectId = (!rawProjectId || rawProjectId.toUpperCase() === 'OTHER') ? null : rawProjectId;
    const employeeId = requestingUser.role === 'ADMIN' && input.employeeId !== undefined && input.employeeId !== null && input.employeeId !== ''
        ? String(input.employeeId).trim()
        : requestingUser.id;
    if (input.workType !== undefined && input.workType !== null && !WORK_TYPES.includes(input.workType)) {
        const err = new Error('workType must be BASELINE, CHANGE_REQUEST, or OTHER');
        err.status = 400;
        throw err;
    }
    const workType = input.workType !== undefined && input.workType !== null
        ? input.workType
        : (projectId ? 'BASELINE' : 'OTHER');
    const rawCrId = input.changeRequestId !== undefined && input.changeRequestId !== null
        ? String(input.changeRequestId).trim()
        : '';
    if (workType !== 'CHANGE_REQUEST' && rawCrId) {
        const err = new Error('changeRequestId must be omitted unless workType is CHANGE_REQUEST');
        err.status = 400;
        throw err;
    }
    if (!projectId && workType === 'CHANGE_REQUEST') {
        const err = new Error('changeRequestId requires an assigned project');
        err.status = 400;
        throw err;
    }
    const changeRequestId = workType === 'CHANGE_REQUEST' && rawCrId ? rawCrId : null;

    const loggedDate = input.loggedDate === undefined || input.loggedDate === null || input.loggedDate === ''
        ? toDateStr(new Date())
        : String(input.loggedDate).trim();
    if (!isValidDateStr(loggedDate)) {
        const err = new Error('loggedDate must be a valid YYYY-MM-DD date');
        err.status = 400;
        throw err;
    }

    let hoursLogged = 0;
    if (input.hoursLogged !== undefined && input.hoursLogged !== null && input.hoursLogged !== '') {
        hoursLogged = Number(input.hoursLogged);
        if (!Number.isFinite(hoursLogged)) {
            const err = new Error('hoursLogged must be a valid number');
            err.status = 400;
            throw err;
        }
    }
    let durationMs = 0;
    if (input.durationMs !== undefined && input.durationMs !== null && input.durationMs !== '') {
        durationMs = Number(input.durationMs);
        if (!Number.isFinite(durationMs) || durationMs < 0) {
            const err = new Error('durationMs must be a non-negative number');
            err.status = 400;
            throw err;
        }
    }
    if (!durationMs && hoursLogged > 0) durationMs = Math.round(hoursLogged * 3600000);
    if (!hoursLogged && durationMs > 0) hoursLogged = round2(durationMs / 3600000);

    if (hoursLogged <= 0 || hoursLogged > 24) {
        const err = new Error('hoursLogged must be greater than 0 and at most 24');
        err.status = 400;
        throw err;
    }

    const empRes = await db.query('SELECT id FROM users WHERE id = $1', [employeeId]);
    if (empRes.rows.length === 0) {
        const err = new Error('Employee not found');
        err.status = 404;
        throw err;
    }

    if (projectId) {
        const projRes = await db.query('SELECT id FROM projects WHERE id = $1', [projectId]);
        if (projRes.rows.length === 0) {
            const err = new Error('Project not found');
            err.status = 404;
            throw err;
        }
        if (requestingUser.role !== 'ADMIN') {
            const access = await getEmployeeProjectAccess(projectId, employeeId);
            if (!access.hasAccess) {
                const err = new Error('You are not assigned to this project');
                err.status = 403;
                throw err;
            }
        }
    }

    if (workType === 'CHANGE_REQUEST') {
        if (!changeRequestId) {
            const err = new Error('changeRequestId is required when workType is CHANGE_REQUEST');
            err.status = 400;
            throw err;
        }
        const { rows: crRows } = await db.query(
            'SELECT id FROM change_requests WHERE id = $1 AND project_id = $2',
            [changeRequestId, projectId]
        );
        if (crRows.length === 0) {
            const err = new Error('Change request does not belong to this project');
            err.status = 400;
            throw err;
        }
    }

    let { workCategory, isBillable } = normalizeWorkCategory(input, true);
    const id = newId('tl');
    const source = input.source === 'TIMER' ? 'TIMER' : 'MANUAL';
    const verificationMode = source === 'TIMER' ? 'AUTO_VERIFIED' : 'REQUIRES_APPROVAL';
    const nowIso = new Date().toISOString();

    let status = 'APPROVED';
    if (source === 'TIMER') {
        // Live timer records are always automatically verified
        status = 'APPROVED';
    } else if (requestingUser.role === 'ADMIN' && input.status && TIME_LOG_STATUSES.includes(input.status)) {
        status = input.status;
    } else if (requestingUser.role !== 'ADMIN') {
        // Employee manual entries always require admin approval
        status = input.status === 'DRAFT' ? 'DRAFT' : 'SUBMITTED';
    }

    const startTime = input.startTime ? String(input.startTime) : null;
    const endTime = input.endTime ? String(input.endTime) : null;
    const submittedAt = status === 'SUBMITTED' ? nowIso : null;
    const approvedBy = status === 'APPROVED' && source === 'MANUAL' ? requestingUser.id : null;
    const approvedByName = status === 'APPROVED'
        ? (source === 'TIMER' ? 'Auto-verified (Live)' : (requestingUser.name || requestingUser.email || 'Admin'))
        : null;
    const approvedAt = status === 'APPROVED' ? nowIso : null;

    const rawTaskCatId = input.taskCategoryId !== undefined && input.taskCategoryId !== null
        ? String(input.taskCategoryId).trim()
        : '';
    const taskCategoryId = (!rawTaskCatId || rawTaskCatId.toUpperCase() === 'OTHER') ? null : rawTaskCatId;
    if (taskCategoryId) {
        const { rows: catRows } = await db.query(
            'SELECT id, name, work_category, is_billable, is_notes_required, status FROM task_categories WHERE id = $1',
            [taskCategoryId]
        );
        if (catRows.length === 0) {
            const err = new Error('Unknown taskCategoryId');
            err.status = 400;
            throw err;
        }
        const cat = catRows[0];
        if (cat.status !== 'ACTIVE') {
            const err = new Error(`Task category "${cat.name}" is inactive and cannot be used for new time logs`);
            err.status = 400;
            throw err;
        }
        if (cat.is_notes_required && !String(input.notes || '').trim()) {
            const err = new Error('Notes are required for the selected task category');
            err.status = 400;
            throw err;
        }
        isBillable = cat.is_billable !== undefined ? Boolean(cat.is_billable) : cat.work_category !== 'NON_BILLABLE';
        workCategory = isBillable ? 'BILLABLE' : 'NON_BILLABLE';
    }

    await db.query(
        `INSERT INTO time_logs (
            id, project_id, employee_id, change_request_id, task_category_id, work_type, work_category, is_billable,
            hours_logged, duration_ms, logged_date, start_time, end_time, notes, source, verification_mode,
            status, submitted_at, approved_by, approved_by_name, approved_at, updated_at
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::numeric(8,2), $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, NOW())`,
        [
            id,
            projectId,
            employeeId,
            changeRequestId,
            taskCategoryId,
            workType,
            workCategory,
            isBillable,
            round2(hoursLogged),
            Math.round(durationMs),
            loggedDate,
            startTime,
            endTime,
            input.notes || '',
            source,
            verificationMode,
            status,
            submittedAt,
            approvedBy,
            approvedByName,
            approvedAt,
        ]
    );

    const logs = await listTimeLogs({ id });
    return logs[0];
}

async function listTimeLogs(filters = {}) {
    const clauses = [];
    const params = [];

    if (filters.id) {
        params.push(filters.id);
        clauses.push(`tl.id = $${params.length}`);
    }
    if (filters.projectId) {
        if (String(filters.projectId).toUpperCase() === 'OTHER') {
            clauses.push('tl.project_id IS NULL');
        } else {
            params.push(filters.projectId);
            clauses.push(`tl.project_id = $${params.length}`);
        }
    }
    if (filters.clientId) {
        params.push(filters.clientId);
        clauses.push(`p.client_id = $${params.length}`);
    }
    if (filters.employeeId) {
        params.push(filters.employeeId);
        clauses.push(`tl.employee_id = $${params.length}`);
    }
    if (filters.taskCategoryId) {
        if (String(filters.taskCategoryId).toUpperCase() === 'OTHER') {
            clauses.push('tl.task_category_id IS NULL');
        } else {
            params.push(filters.taskCategoryId);
            clauses.push(`tl.task_category_id = $${params.length}`);
        }
    }
    if (filters.workType && WORK_TYPES.includes(filters.workType)) {
        params.push(filters.workType);
        clauses.push(`tl.work_type = $${params.length}`);
    }
    if (filters.workCategory && WORK_CATEGORIES.includes(String(filters.workCategory).toUpperCase())) {
        params.push(String(filters.workCategory).toUpperCase());
        clauses.push(`tl.work_category = $${params.length}`);
    }
    if (filters.isBillable !== undefined && filters.isBillable !== null && filters.isBillable !== '') {
        const flag = filters.isBillable === true || filters.isBillable === 'true' || filters.isBillable === 'BILLABLE';
        params.push(flag);
        clauses.push(`tl.is_billable = $${params.length}`);
    }
    if (filters.status && TIME_LOG_STATUSES.includes(String(filters.status).toUpperCase())) {
        params.push(String(filters.status).toUpperCase());
        clauses.push(`tl.status = $${params.length}`);
    }
    if (filters.source && (filters.source === 'MANUAL' || filters.source === 'TIMER')) {
        params.push(filters.source);
        clauses.push(`tl.source = $${params.length}`);
    }
    if (filters.startDate) {
        params.push(filters.startDate);
        clauses.push(`tl.logged_date >= $${params.length}`);
    }
    if (filters.endDate) {
        params.push(filters.endDate);
        clauses.push(`tl.logged_date <= $${params.length}`);
    }

    const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
    const { rows } = await db.query(
        `SELECT tl.*,
                p.title AS project_title,
                p.project_code,
                p.client_id,
                c.client_name,
                u.employee_code,
                u.name AS employee_name,
                cr.title AS change_request_title,
                tc.name AS task_category_name
         FROM time_logs tl
         LEFT JOIN projects p ON p.id = tl.project_id
         LEFT JOIN clients c ON c.id = p.client_id
         JOIN users u ON u.id = tl.employee_id
         LEFT JOIN change_requests cr ON cr.id = tl.change_request_id
         LEFT JOIN task_categories tc ON tc.id = tl.task_category_id
         ${where}
         ORDER BY tl.logged_date DESC, tl.created_at DESC`,
        params
    );
    return rows.map(mapTimeLog);
}

async function updateTimeLog(id, updates, requestingUser) {
    const { rows } = await db.query('SELECT * FROM time_logs WHERE id = $1', [id]);
    if (rows.length === 0) return null;
    const existing = rows[0];
    const isAdmin = requestingUser.role === 'ADMIN';

    if (!isAdmin && existing.employee_id !== requestingUser.id) {
        const err = new Error('You can only update your own time logs');
        err.status = 403;
        throw err;
    }
    if (!isAdmin && !['DRAFT', 'REJECTED'].includes(existing.status)) {
        const err = new Error('Only draft or rejected entries can be edited by employees');
        err.status = 409;
        throw err;
    }

    const nowIso = new Date().toISOString();
    let status = existing.status;
    let submittedAt = existing.submitted_at;
    let approvedBy = existing.approved_by;
    let approvedByName = existing.approved_by_name;
    let approvedAt = existing.approved_at;
    let rejectedReason = existing.rejected_reason;
    let lockedAt = existing.locked_at;

    if (updates.status !== undefined) {
        const nextStatus = String(updates.status).toUpperCase();
        if (!TIME_LOG_STATUSES.includes(nextStatus)) {
            const err = new Error('Invalid status');
            err.status = 400;
            throw err;
        }
        if (existing.source === 'TIMER' && !['APPROVED', 'LOCKED'].includes(nextStatus)) {
            const err = new Error('Live timer entries are automatically verified and can only be APPROVED or LOCKED');
            err.status = 409;
            throw err;
        }
        if (!isAdmin && !['DRAFT', 'SUBMITTED'].includes(nextStatus)) {
            const err = new Error('Only admins can approve, reject, or lock time logs');
            err.status = 403;
            throw err;
        }
        status = nextStatus;
        if (nextStatus === 'SUBMITTED') {
            submittedAt = nowIso;
            rejectedReason = null;
        } else if (nextStatus === 'APPROVED') {
            approvedBy = requestingUser.id;
            approvedByName = requestingUser.name || requestingUser.email || 'Admin';
            approvedAt = nowIso;
            rejectedReason = null;
        } else if (nextStatus === 'REJECTED') {
            approvedBy = requestingUser.id;
            approvedByName = requestingUser.name || requestingUser.email || 'Admin';
            approvedAt = nowIso;
            rejectedReason = updates.rejectedReason ? String(updates.rejectedReason).trim() : (existing.rejected_reason || null);
        } else if (nextStatus === 'LOCKED') {
            lockedAt = nowIso;
            if (!approvedAt) {
                approvedBy = requestingUser.id;
                approvedByName = requestingUser.name || requestingUser.email || 'Admin';
                approvedAt = nowIso;
            }
        }
    }

    const { workCategory, isBillable } = (updates.workCategory !== undefined || updates.isBillable !== undefined)
        ? normalizeWorkCategory(updates, existing.is_billable)
        : { workCategory: existing.work_category || (existing.is_billable ? 'BILLABLE' : 'NON_BILLABLE'), isBillable: Boolean(existing.is_billable) };

    const notes = updates.notes !== undefined ? String(updates.notes) : (existing.notes || '');
    const hoursLogged = updates.hoursLogged !== undefined ? round2(Number(updates.hoursLogged)) : toNum(existing.hours_logged);
    if (!Number.isFinite(hoursLogged) || hoursLogged <= 0 || hoursLogged > 24) {
        const err = new Error('hoursLogged must be between 0 and 24');
        err.status = 400;
        throw err;
    }
    const durationMs = updates.durationMs !== undefined
        ? Math.round(Number(updates.durationMs))
        : (updates.hoursLogged !== undefined ? Math.round(hoursLogged * 3600000) : Number(existing.duration_ms || 0));

    await db.query(
        `UPDATE time_logs
         SET work_category = $2,
             is_billable = $3,
             hours_logged = $4::numeric(8,2),
             duration_ms = $5,
             notes = $6,
             status = $7,
             submitted_at = $8,
             approved_by = $9,
             approved_by_name = $10,
             approved_at = $11,
             rejected_reason = $12,
             locked_at = $13,
             updated_at = NOW()
         WHERE id = $1`,
        [id, workCategory, isBillable, hoursLogged, durationMs, notes, status, submittedAt, approvedBy, approvedByName, approvedAt, rejectedReason, lockedAt]
    );

    const updated = await listTimeLogs({ id });
    return updated[0] || null;
}

async function lockTimeLogsInRange(dateFrom, dateTo, requestingUser) {
    if (!isValidDateStr(dateFrom) || !isValidDateStr(dateTo)) {
        const err = new Error('dateFrom and dateTo must be valid YYYY-MM-DD dates');
        err.status = 400;
        throw err;
    }
    const { rows: lockedRows } = await db.query(
        `UPDATE time_logs
         SET status = 'LOCKED', locked_at = NOW(), updated_at = NOW()
         WHERE logged_date >= $1 AND logged_date <= $2 AND status = 'APPROVED'
         RETURNING id`,
        [dateFrom, dateTo]
    );
    const { rows: skippedRows } = await db.query(
        `SELECT COUNT(*)::int AS cnt
         FROM time_logs
         WHERE logged_date >= $1 AND logged_date <= $2 AND status <> 'LOCKED'`,
        [dateFrom, dateTo]
    );
    return {
        locked: lockedRows.length,
        skipped: skippedRows[0] ? skippedRows[0].cnt : 0,
        lockedBy: requestingUser.name || requestingUser.email,
    };
}

async function bulkUpdateTimeLogStatus(ids, nextStatus, requestingUser, reason = null) {
    if (!Array.isArray(ids) || ids.length === 0) {
        const err = new Error('ids must be a non-empty array');
        err.status = 400;
        throw err;
    }
    const status = String(nextStatus || '').toUpperCase();
    if (!['APPROVED', 'REJECTED', 'LOCKED'].includes(status)) {
        const err = new Error('status must be APPROVED, REJECTED, or LOCKED');
        err.status = 400;
        throw err;
    }
    const adminName = requestingUser.name || requestingUser.email || 'Admin';
    const { rows } = await db.query(
        `UPDATE time_logs
         SET status = $2,
             approved_by = COALESCE(approved_by, $3),
             approved_by_name = COALESCE(approved_by_name, $4),
             approved_at = CASE WHEN $2 IN ('APPROVED', 'REJECTED') THEN NOW() ELSE COALESCE(approved_at, NOW()) END,
             rejected_reason = CASE WHEN $2 = 'REJECTED' THEN $5 ELSE NULL END,
             locked_at = CASE WHEN $2 = 'LOCKED' THEN NOW() ELSE locked_at END,
             updated_at = NOW()
         WHERE id = ANY($1::text[])
         RETURNING id`,
        [ids, status, requestingUser.id, adminName, reason || null]
    );
    return { updated: rows.length };
}

async function deleteTimeLog(id, requestingUser) {
    const { rows } = await db.query('SELECT * FROM time_logs WHERE id = $1', [id]);
    if (rows.length === 0) return { found: false };
    const existing = rows[0];
    if (requestingUser.role !== 'ADMIN' && existing.employee_id !== requestingUser.id) {
        const err = new Error('You can only delete your own time logs');
        err.status = 403;
        throw err;
    }
    await db.query('DELETE FROM time_logs WHERE id = $1', [id]);
    return { found: true, deleted: mapTimeLog(existing) };
}

// ---------------------------------------------------------------------------
// Phase 5: 6-Month Audit Report & Payout Ledger
// ---------------------------------------------------------------------------

async function generateSixMonthAuditReport(startDateStr, endDateStr) {
    if (!isValidDateStr(startDateStr) || !isValidDateStr(endDateStr)) {
        const err = new Error('startDate and endDate must be valid YYYY-MM-DD dates');
        err.status = 400;
        throw err;
    }
    if (endDateStr < startDateStr) {
        const err = new Error('endDate cannot be before startDate');
        err.status = 400;
        throw err;
    }

    const { rows: projRows } = await db.query(
        `SELECT p.*, c.client_name, c.company_name, c.country
         FROM projects p
         JOIN clients c ON c.id = p.client_id
         WHERE p.start_date <= $2 AND (p.end_date IS NULL OR p.end_date >= $1)`,
        [startDateStr, endDateStr]
    );

    const projectIds = projRows.map(p => p.id);
    if (projectIds.length === 0) {
        return {
            auditWindow: { startDate: startDateStr, endDate: endDateStr },
            summary: {
                projectsCount: 0,
                clientsCount: 0,
                employeesCount: 0,
                totalRevenueBase: 0,
                totalPayoutCost: 0,
                totalDeliveryCost: 0,
                netProfit: 0,
                overallMarginPercent: 0,
                marginPercent: 0,
                totalHoursLogged: 0,
                totalHours: 0,
                totalChangeRequests: 0,
                unbilledChangeRequests: 0,
            },
            clientReport: [],
            employeeReport: [],
        };
    }

    const [assignRes, crRes, crAssignRes, logRes] = await Promise.all([
        db.query(
            `SELECT pa.*, u.employee_code, u.name AS full_name, u.department, u.designation
             FROM project_assignments pa
             JOIN users u ON u.id = pa.employee_id
             WHERE pa.project_id = ANY($1::text[])
               AND pa.assigned_at >= $2::date
               AND pa.assigned_at < ($3::date + INTERVAL '1 day')`,
            [projectIds, startDateStr, endDateStr]
        ),
        db.query(
            `SELECT * FROM change_requests
             WHERE project_id = ANY($1::text[])
               AND requested_at >= $2::date
               AND requested_at < ($3::date + INTERVAL '1 day')`,
            [projectIds, startDateStr, endDateStr]
        ),
        db.query(
            `SELECT cra.*, cr.project_id, u.employee_code, u.name AS full_name, u.department, u.designation
             FROM change_request_assignments cra
             JOIN change_requests cr ON cr.id = cra.change_request_id
             JOIN users u ON u.id = cra.employee_id
             WHERE cr.project_id = ANY($1::text[])
               AND cra.assigned_at >= $2::date
               AND cra.assigned_at < ($3::date + INTERVAL '1 day')`,
            [projectIds, startDateStr, endDateStr]
        ),
        db.query(
            `SELECT tl.*, u.employee_code, u.name AS full_name, u.department, u.designation
             FROM time_logs tl
             JOIN users u ON u.id = tl.employee_id
             WHERE tl.project_id = ANY($1::text[])
               AND tl.logged_date >= $2 AND tl.logged_date <= $3
               AND tl.status IN ('APPROVED', 'LOCKED')`,
            [projectIds, startDateStr, endDateStr]
        ),
    ]);

    const clientAuditMap = new Map();
    const employeeAuditMap = new Map();

    const ensureEmployee = (employeeId, employeeCode, fullName, department = '', designation = '') => {
        if (!employeeAuditMap.has(employeeId)) {
            employeeAuditMap.set(employeeId, {
                employeeId,
                employeeCode,
                fullName,
                department: department || 'General',
                designation: designation || '',
                projectsWorked: new Set(),
                basePayCents: 0n,
                crPayCents: 0n,
                allocatedBaseHoursCents: 0n,
                actualBaseHoursCents: 0n,
                crHoursCents: 0n,
                changeRequestsHandled: 0,
            });
        }
        return employeeAuditMap.get(employeeId);
    };

    for (const proj of projRows) {
        const projCrs = crRes.rows.filter(cr => cr.project_id === proj.id);
        const projAssigns = assignRes.rows.filter(a => a.project_id === proj.id);
        const projCrAssigns = crAssignRes.rows.filter(ca => ca.project_id === proj.id);
        const projLogs = logRes.rows.filter(l => l.project_id === proj.id);

        const crRevenueCents = projCrs.reduce((s, cr) => s + (cr.is_billable ? toCents(cr.extra_revenue_base) : 0n), 0n);
        const basePayoutsCents = projAssigns.reduce((s, a) => s + toCents(a.fixed_pay_amount), 0n);
        const crPayoutsCents = projCrAssigns.reduce((s, ca) => s + toCents(ca.extra_pay_amount), 0n);

        const cEntry = clientAuditMap.get(proj.client_id) || {
            clientId: proj.client_id,
            clientName: proj.client_name,
            companyName: proj.company_name || proj.client_name,
            country: proj.country || 'India',
            projectsCount: 0,
            totalRevenueCents: 0n,
            totalBasePayoutsCents: 0n,
            totalChangePayoutsCents: 0n,
            totalChangeRequests: 0,
            unbilledChangeRequests: 0,
        };
        cEntry.projectsCount += 1;
        const projectStartDate = toDateStr(proj.start_date);
        const baseRevenueInWindowCents = projectStartDate >= startDateStr && projectStartDate <= endDateStr
            ? toCents(proj.base_revenue_locked)
            : 0n;
        cEntry.totalRevenueCents += baseRevenueInWindowCents + crRevenueCents;
        cEntry.totalBasePayoutsCents += basePayoutsCents;
        cEntry.totalChangePayoutsCents += crPayoutsCents;
        cEntry.totalChangeRequests += projCrs.length;
        cEntry.unbilledChangeRequests += projCrs.filter(cr => !cr.is_billable).length;
        clientAuditMap.set(proj.client_id, cEntry);

        for (const assign of projAssigns) {
            const eEntry = ensureEmployee(
                assign.employee_id,
                assign.employee_code,
                assign.full_name,
                assign.department,
                assign.designation,
            );
            eEntry.projectsWorked.add(proj.id);
            eEntry.basePayCents += toCents(assign.fixed_pay_amount);
            eEntry.allocatedBaseHoursCents += toCents(assign.allocated_hours);
        }

        for (const crAssign of projCrAssigns) {
            const eEntry = ensureEmployee(
                crAssign.employee_id,
                crAssign.employee_code,
                crAssign.full_name,
                crAssign.department,
                crAssign.designation,
            );
            eEntry.projectsWorked.add(proj.id);
            eEntry.crPayCents += toCents(crAssign.extra_pay_amount);
            eEntry.changeRequestsHandled += 1;
        }

        for (const log of projLogs) {
            const eEntry = ensureEmployee(
                log.employee_id,
                log.employee_code,
                log.full_name,
                log.department,
                log.designation,
            );
            eEntry.projectsWorked.add(proj.id);
            const hrsCents = toCents(log.hours_logged);
            if (log.work_type === 'BASELINE') {
                eEntry.actualBaseHoursCents += hrsCents;
            } else {
                eEntry.crHoursCents += hrsCents;
            }
        }
    }

    const clientEntries = Array.from(clientAuditMap.values());
    const clientReport = clientEntries
        .map(c => {
            const totalCostCents = c.totalBasePayoutsCents + c.totalChangePayoutsCents;
            const netProfitCents = c.totalRevenueCents - totalCostCents;
            const totalBasePayouts = fromCents(c.totalBasePayoutsCents);
            const totalChangePayouts = fromCents(c.totalChangePayoutsCents);
            const totalCost = fromCents(totalCostCents);
            const netProfit = fromCents(netProfitCents);
            return {
                clientId: c.clientId,
                clientName: c.clientName,
                companyName: c.companyName,
                country: c.country,
                projectsCount: c.projectsCount,
                projectsDelivered: c.projectsCount,
                totalRevenueBase: fromCents(c.totalRevenueCents),
                totalBasePayouts,
                totalChangePayouts,
                basePayouts: totalBasePayouts,
                crPayouts: totalChangePayouts,
                totalPayoutCost: totalCost,
                totalCost,
                netProfit,
                profitMarginPercent: c.totalRevenueCents > 0n
                    ? divRound2(netProfitCents, c.totalRevenueCents, 100n)
                    : 0,
                totalChangeRequests: c.totalChangeRequests,
                unbilledChangeRequests: c.unbilledChangeRequests,
                unbilledChangeRatioPercent: c.totalChangeRequests > 0
                    ? divRound2(BigInt(c.unbilledChangeRequests), BigInt(c.totalChangeRequests), 100n)
                    : 0,
            };
        })
        .sort((a, b) => b.netProfit - a.netProfit);

    const employeeEntries = Array.from(employeeAuditMap.values());
    const employeeReport = employeeEntries
        .map(e => {
            const totalEarnedCents = e.basePayCents + e.crPayCents;
            const totalHoursCents = e.actualBaseHoursCents + e.crHoursCents;
            const totalEarned = fromCents(totalEarnedCents);
            const totalHours = fromCents(totalHoursCents);
            return {
                employeeId: e.employeeId,
                employeeCode: e.employeeCode,
                fullName: e.fullName,
                department: e.department,
                designation: e.designation,
                projectsHandled: e.projectsWorked.size,
                projectsCount: e.projectsWorked.size,
                basePayEarned: fromCents(e.basePayCents),
                changeRequestPayEarned: fromCents(e.crPayCents),
                totalEarned,
                allocatedBaseHours: fromCents(e.allocatedBaseHoursCents),
                actualBaseHours: fromCents(e.actualBaseHoursCents),
                changeRequestHours: fromCents(e.crHoursCents),
                totalHoursWorked: totalHours,
                totalHours,
                effectiveHourlyCost: totalHoursCents > 0n
                    ? divRound2(totalEarnedCents, totalHoursCents, 1n)
                    : 0,
                estimationAccuracyRatio: e.actualBaseHoursCents > 0n
                    ? divRound2(e.allocatedBaseHoursCents, e.actualBaseHoursCents, 1n)
                    : null,
                changeRequestsHandled: e.changeRequestsHandled,
            };
        })
        .sort((a, b) => b.totalEarned - a.totalEarned);

    const totalRevenueCents = clientEntries.reduce((s, c) => s + c.totalRevenueCents, 0n);
    const totalDeliveryCostCents = clientEntries.reduce((s, c) => s + c.totalBasePayoutsCents + c.totalChangePayoutsCents, 0n);
    const netProfitCents = totalRevenueCents - totalDeliveryCostCents;
    const totalHoursCents = employeeEntries.reduce((s, e) => s + e.actualBaseHoursCents + e.crHoursCents, 0n);
    const totalChangeRequests = clientReport.reduce((s, c) => s + c.totalChangeRequests, 0);
    const unbilledChangeRequests = clientReport.reduce((s, c) => s + c.unbilledChangeRequests, 0);
    const marginPercent = totalRevenueCents > 0n ? divRound2(netProfitCents, totalRevenueCents, 100n) : 0;
    const totalDeliveryCost = fromCents(totalDeliveryCostCents);
    const totalHours = fromCents(totalHoursCents);

    return {
        auditWindow: { startDate: startDateStr, endDate: endDateStr },
        summary: {
            projectsCount: projRows.length,
            clientsCount: clientReport.length,
            employeesCount: employeeReport.length,
            totalRevenueBase: fromCents(totalRevenueCents),
            totalPayoutCost: totalDeliveryCost,
            totalDeliveryCost,
            netProfit: fromCents(netProfitCents),
            overallMarginPercent: marginPercent,
            marginPercent,
            totalHoursLogged: totalHours,
            totalHours,
            totalChangeRequests,
            unbilledChangeRequests,
        },
        clientReport,
        employeeReport,
    };
}

async function listPayoutLedger(filters = {}) {
    const clauses = [];
    const params = [];
    if (filters.projectId) {
        params.push(filters.projectId);
        clauses.push(`pl.project_id = $${params.length}`);
    }
    if (filters.employeeId) {
        params.push(filters.employeeId);
        clauses.push(`pl.employee_id = $${params.length}`);
    }
    if (filters.status && PAYOUT_STATUSES.includes(filters.status)) {
        params.push(filters.status);
        clauses.push(`pl.status = $${params.length}`);
    }
    const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
    const { rows } = await db.query(
        `SELECT pl.*, u.employee_code, u.name AS employee_name, p.project_code, p.title AS project_title, cr.title AS change_title
         FROM payout_ledger pl
         JOIN users u ON u.id = pl.employee_id
         JOIN projects p ON p.id = pl.project_id
         LEFT JOIN change_requests cr ON cr.id = pl.change_request_id
         ${where}
         ORDER BY pl.created_at DESC`,
        params
    );
    return rows.map(r => ({
        id: r.id,
        employeeId: r.employee_id,
        employeeCode: r.employee_code,
        employeeName: r.employee_name,
        projectId: r.project_id,
        projectCode: r.project_code,
        projectTitle: r.project_title,
        changeRequestId: r.change_request_id,
        changeTitle: r.change_title || null,
        assignmentId: r.assignment_id,
        crAssignmentId: r.cr_assignment_id,
        payoutType: r.payout_type,
        amountBase: toNum(r.amount_base),
        status: r.status,
        approvedAt: toIso(r.approved_at),
        paidAt: toIso(r.paid_at),
        createdAt: toIso(r.created_at),
    }));
}

module.exports = {
    PROJECT_STATUSES,
    PAY_MODELS,
    WORK_TYPES,
    PAYOUT_STATUSES,
    isValidDateStr,
    createClient,
    listClients,
    getClientById,
    updateClient,
    deleteClient,
    getClientProjectsWithMetrics,
    createProjectWithManualSetup,
    listProjects,
    getProjectById,
    updateProject,
    deleteProject,
    assignProjectMember,
    updateProjectAssignment,
    removeProjectAssignment,
    createChangeRequest,
    listChangeRequests,
    updateChangeRequest,
    assignEmployeeToChangeRequest,
    updateChangeRequestAssignment,
    getProjectTeamAndPayouts,
    getEmployeeProjectAccess,
    getEmployeeProjects,
    getEmployeeProjectWorkspace,
    createTimeLog,
    listTimeLogs,
    updateTimeLog,
    lockTimeLogsInRange,
    bulkUpdateTimeLogStatus,
    deleteTimeLog,
    generateSixMonthAuditReport,
    listPayoutLedger,
};
