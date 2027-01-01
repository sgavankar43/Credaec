#!/usr/bin/env node
/*
 * Resets/initializes the normalized PMS PostgreSQL schema and seeds:
 * - Admin & Employee accounts
 * - International Clients
 * - Projects with manual cost & locked FX rates
 * - Core Team Assignments (PROJECT_BASE_PAY -> PayoutLedger)
 * - Last-Minute Change Requests & Selective Staffing (LAST_MINUTE_CHANGE_PAY -> PayoutLedger)
 * - Baseline & Change-Request Time Logs
 *
 *   npm run db:seed            (seeds missing rows idempotently)
 *   npm run db:seed -- --reset (rebuilds tables cleanly for fresh PMS schema)
 */
const path = require('path');
const bcrypt = require('bcryptjs');
require('dotenv').config({ path: path.join(__dirname, '..', '..', '.env') });

const db = require('../db.cjs');
const pmsService = require('../services/pmsService.cjs');

const RESET = process.argv.includes('--reset');

const SEED_USERS = [
    { id: 'TESTADM/01-26', employeeCode: 'TESTADM/01-26', name: 'Test Admin', email: 'admin@credaec.in', role: 'ADMIN', department: 'Management', designation: 'System Administrator', initials: 'TA' },
    { id: 'TESTUSR/01-26', employeeCode: 'TESTUSR/01-26', name: 'Test Employee', email: 'user@credaec.in', role: 'EMPLOYEE', department: 'Structural Department', designation: 'Structural Engineer', initials: 'TE' },
    { id: 'CRED001/06-22', employeeCode: 'CRED001/06-22', name: 'Dhiraj Vasu', email: 'dhiraj@credaec.in', role: 'ADMIN', department: 'Top Management', designation: 'Co-Founder & CEO', initials: 'DV' },
    { id: 'CRED002/06-22', employeeCode: 'CRED002/06-22', name: 'Gaurav Kumar', email: 'gaurav@credaec.in', role: 'ADMIN', department: 'Top Management', designation: 'Co-Founder & COO', initials: 'GK' },
    { id: 'CRED003/02-24', employeeCode: 'CRED003/02-24', name: 'Yogesh Dabhole', email: 'yogesh@credaec.in', role: 'ADMIN', department: 'Top Management', designation: 'Co-Founder & MD', initials: 'YD' },
    { id: 'CRED004/08-22', employeeCode: 'CRED004/08-22', name: 'Naresh Prajapati', email: 'naresh@credaec.in', role: 'EMPLOYEE', department: 'Structural Department', designation: 'Sr. Structural Design Engineer', initials: 'NP' },
    { id: 'CRED006/02-24', employeeCode: 'CRED006/02-24', name: 'Abhishek Jondhalekar', email: 'abhishek@credaec.in', role: 'EMPLOYEE', department: 'Structural Department', designation: 'Sr. Structural CAD Engineer', initials: 'AJ' },
    { id: 'CRED007/05-24', employeeCode: 'CRED007/05-24', name: 'Rajnandini Lad', email: 'rajnandini@credaec.in', role: 'EMPLOYEE', department: 'Structural Department', designation: 'Jr. Structural CAD Engineer', initials: 'RL' },
    { id: 'CRED008/10-24', employeeCode: 'CRED008/10-24', name: 'Swanand Patil', email: 'swanand@credaec.in', role: 'EMPLOYEE', department: 'Structural Department', designation: 'Jr. Structural CAD Engineer', initials: 'SP' },
    { id: 'CRED012/06-25', employeeCode: 'CRED012/06-25', name: 'Disha Patil', email: 'disha@credaec.in', role: 'EMPLOYEE', department: 'Structural Department', designation: 'Jr. Structural Engineer', initials: 'DP' },
    { id: 'CRED013/06-25', employeeCode: 'CRED013/06-25', name: 'Prerana Shinde', email: 'prerana@credaec.in', role: 'EMPLOYEE', department: 'Structural Department', designation: 'Jr. Structural Design Engineer', initials: 'PS' },
    { id: 'CRED014/06-25', employeeCode: 'CRED014/06-25', name: 'Pranali Patil', email: 'pranali@credaec.in', role: 'EMPLOYEE', department: 'Structural Department', designation: 'Jr. Structural CAD Engineer', initials: 'PP' },
    { id: 'CRED015/06-25', employeeCode: 'CRED015/06-25', name: 'Rohit More', email: 'rohit@credaec.in', role: 'EMPLOYEE', department: 'Structural Department', designation: 'Jr. Structural CAD Engineer', initials: 'RM' },
    { id: 'CRED021/01-26', employeeCode: 'CRED021/01-26', name: 'Kailas Mirajkar', email: 'kailas@credaec.in', role: 'EMPLOYEE', department: 'Structural Department', designation: 'Jr. Structural CAD Engineer', initials: 'KM' },
    { id: 'CRED023/01-26', employeeCode: 'CRED023/01-26', name: 'Ravirekhela Ajith', email: 'ajith@credaec.in', role: 'EMPLOYEE', department: 'Structural Department', designation: 'Jr. Structural Design Engineer', initials: 'RA' },
    { id: 'CRED024/04-26', employeeCode: 'CRED024/04-26', name: 'Unnati Parmar', email: 'unnati@credaec.in', role: 'EMPLOYEE', department: 'Structural Department', designation: 'Jr. Structural Design Engineer', initials: 'UP' },
    { id: 'CRED025/04-26', employeeCode: 'CRED025/04-26', name: 'Pranay Gujar', email: 'pranay@credaec.in', role: 'EMPLOYEE', department: 'Structural Department', designation: 'Jr. Structural Design Engineer', initials: 'PG' },
    { id: 'CRED027/03-26', employeeCode: 'CRED027/03-26', name: 'Anisha Bhosale', email: 'anisha@credaec.in', role: 'EMPLOYEE', department: 'Structural Department', designation: 'Jr. Structural Design Intern', initials: 'AB' },
];

async function main() {
    if (RESET) {
        // Drop legacy & old tables cleanly so the schema strictly matches the normalized PMS architecture
        await db.query(`
            DROP TABLE IF EXISTS
                payout_ledger, active_timers, time_logs, change_request_assignments,
                change_requests, project_assignments, projects, clients,
                notifications, password_reset_tokens, refresh_tokens, audit_logs, settings, users,
                invoices, payroll_runs, payroll_records, employee_rates, approvals,
                availability, task_categories, time_entries
            CASCADE
        `);
    }

    await db.init();

    const defaultPassword = process.env.SEED_DEFAULT_PASSWORD || 'Credence@2026';
    const passwordHash = bcrypt.hashSync(defaultPassword, 10);

    for (const u of SEED_USERS) {
        await db.query(
            `INSERT INTO users (id, employee_code, name, email, password_hash, role, department, designation, avatar_initials, status)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'ACTIVE')
             ON CONFLICT (id) DO NOTHING`,
            [u.id, u.employeeCode, u.name, u.email.toLowerCase(), passwordHash, u.role, u.department, u.designation, u.initials]
        );
    }

    const { rows: existingClients } = await db.query('SELECT id FROM clients LIMIT 1');
    if (existingClients.length === 0) {
        const c1 = await pmsService.createClient({
            clientName: 'Northbridge Structural Corp',
            companyName: 'Northbridge Structural Corp LLC',
            country: 'United States',
            defaultCurrency: 'USD',
            email: 'pmo@northbridge-eng.example',
        });
        const c2 = await pmsService.createClient({
            clientName: 'Thames AEC Partners',
            companyName: 'Thames AEC Partners Ltd',
            country: 'United Kingdom',
            defaultCurrency: 'GBP',
            email: 'projects@thamesaec.example',
        });

        const p1 = await pmsService.createProjectWithManualSetup({
            clientId: c1.id,
            projectCode: 'NB-TOWER-26',
            title: 'Northbridge 42-Story Tower Frame',
            currencyCode: 'USD',
            estimatedHours: 320,
            hourlyClientRate: 85,
            manualProjectCost: 26500,
            manualExchangeRate: 84.5,
            status: 'ACTIVE',
            startDate: '2026-10-01',
            endDate: '2027-01-31',
            description: 'Structural analysis, gravity framing, and seismic lateral detailing for Northbridge Tower.',
            assignments: [
                { employeeId: 'TESTUSR/01-26', assignedRole: 'ENGINEER', allocatedHours: 160, fixedPayAmount: 180000 },
                { employeeId: 'CRED004/08-22', assignedRole: 'LEAD_ENGINEER', allocatedHours: 160, fixedPayAmount: 240000 },
            ],
        }, 'TESTADM/01-26');

        const p2 = await pmsService.createProjectWithManualSetup({
            clientId: c2.id,
            projectCode: 'THM-MOD-09',
            title: 'Canary Wharf Modular Podium',
            currencyCode: 'GBP',
            estimatedHours: 180,
            hourlyClientRate: 75,
            manualProjectCost: 13200,
            manualExchangeRate: 107.2,
            status: 'ACTIVE',
            startDate: '2026-11-01',
            description: 'Modular steel connection design and shop drawing coordination.',
            assignments: [
                { employeeId: 'CRED006/02-24', assignedRole: 'CAD_LEAD', allocatedHours: 100, fixedPayAmount: 165000 },
                { employeeId: 'CRED007/05-24', assignedRole: 'DRAFTER', allocatedHours: 80, fixedPayAmount: 95000 },
            ],
        }, 'TESTADM/01-26');

        // Last-minute change request on p1: Billable + selective staffing (core user + variable-only specialist)
        const cr1 = await pmsService.createChangeRequest(p1.id, {
            title: 'Cantilever Canopy Wind-Load Redesign',
            description: 'Client added late facade canopy overhang requiring wind tunnel load revisions.',
            isBillable: true,
            clientExtraFee: 3200,
            status: 'ACTIVE',
        });
        await pmsService.assignEmployeeToChangeRequest(cr1.id, {
            employeeId: 'TESTUSR/01-26',
            payModel: 'FLAT',
            hoursWorked: 14,
            rateOrFlatFee: 35000,
        });
        await pmsService.assignEmployeeToChangeRequest(cr1.id, {
            employeeId: 'CRED006/02-24',
            payModel: 'HOURLY',
            hoursWorked: 18,
            rateOrFlatFee: 1200,
        });

        // Unbilled goodwill change request on p1
        const cr2 = await pmsService.createChangeRequest(p1.id, {
            title: 'Re-export BIM LOD-350 Sheet Package',
            description: 'Goodwill re-export per client CAD layer convention update.',
            isBillable: false,
            clientExtraFee: 0,
            status: 'COMPLETED',
        });
        await pmsService.assignEmployeeToChangeRequest(cr2.id, {
            employeeId: 'CRED007/05-24',
            payModel: 'FLAT',
            hoursWorked: 8,
            rateOrFlatFee: 12000,
        });

        // Baseline & Change Request Time Logs (valid daily logs <= 24h, categorized as live/auto-verified timer records)
        const adminActor = { id: 'TESTADM/01-26', role: 'ADMIN' };
        for (const d of ['2026-11-10', '2026-11-11', '2026-11-12', '2026-11-13', '2026-11-14', '2026-11-17', '2026-11-18', '2026-11-19']) {
            await pmsService.createTimeLog({ projectId: p1.id, employeeId: 'TESTUSR/01-26', workType: 'BASELINE', source: 'TIMER', hoursLogged: 8, loggedDate: d, notes: 'Primary gravity model & slab check' }, adminActor);
        }
        await pmsService.createTimeLog({ projectId: p1.id, employeeId: 'TESTUSR/01-26', changeRequestId: cr1.id, workType: 'CHANGE_REQUEST', source: 'TIMER', hoursLogged: 7.5, loggedDate: '2026-12-03', notes: 'Canopy finite-element stress check' }, adminActor);
        await pmsService.createTimeLog({ projectId: p1.id, employeeId: 'TESTUSR/01-26', changeRequestId: cr1.id, workType: 'CHANGE_REQUEST', source: 'TIMER', hoursLogged: 6.5, loggedDate: '2026-12-04', notes: 'Canopy deflection verification' }, adminActor);

        for (const d of ['2026-11-11', '2026-11-12', '2026-11-13', '2026-11-14', '2026-11-18', '2026-11-19', '2026-11-20']) {
            await pmsService.createTimeLog({ projectId: p1.id, employeeId: 'CRED004/08-22', workType: 'BASELINE', source: 'TIMER', hoursLogged: 8.5, loggedDate: d, notes: 'Seismic shear wall review' }, adminActor);
        }
        await pmsService.createTimeLog({ projectId: p1.id, employeeId: 'CRED006/02-24', changeRequestId: cr1.id, workType: 'CHANGE_REQUEST', source: 'TIMER', hoursLogged: 9, loggedDate: '2026-12-05', notes: 'Canopy steel connection drawings' }, adminActor);
        await pmsService.createTimeLog({ projectId: p1.id, employeeId: 'CRED006/02-24', changeRequestId: cr1.id, workType: 'CHANGE_REQUEST', source: 'TIMER', hoursLogged: 9, loggedDate: '2026-12-06', notes: 'Canopy fabrication details' }, adminActor);
        await pmsService.createTimeLog({ projectId: p1.id, employeeId: 'CRED007/05-24', changeRequestId: cr2.id, workType: 'CHANGE_REQUEST', source: 'TIMER', hoursLogged: 8, loggedDate: '2026-12-06', notes: 'Re-exported BIM sheets' }, adminActor);
        for (const d of ['2026-11-24', '2026-11-25', '2026-11-26', '2026-11-27']) {
            await pmsService.createTimeLog({ projectId: p2.id, employeeId: 'CRED006/02-24', workType: 'BASELINE', source: 'TIMER', hoursLogged: 8, loggedDate: d, notes: 'Modular splice plate detailing' }, adminActor);
        }
    }

    const { rows: existingEvents } = await db.query('SELECT COUNT(*)::int AS cnt FROM calendar_events');
    if (existingEvents[0].cnt === 0) {
        const { rows: seedProjs } = await db.query('SELECT id, project_code FROM projects ORDER BY created_at ASC LIMIT 2');
        const p1Id = seedProjs[0]?.id || null;
        const p2Id = seedProjs[1]?.id || null;
        const now = new Date();
        const ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
        const events = [
            ['evt_seed_1', 'Q1 Engineering Kickoff', 'Review delivery milestones, FX targets, and core team allocations across active client projects.', `${ym}-04`, '10:00:00', '11:30:00', false, 'COMPANY', 'Main Conference Room / Zoom', null],
            ['evt_seed_2', 'BIM Coordination Standup', 'Weekly clash detection sync for Northbridge Tower structural & MEP sheets.', `${ym}-04`, '14:30:00', '15:15:00', false, 'MEETING', 'Room B · MS Teams', p1Id],
            ['evt_seed_3', 'Canopy Wind-Load Submission', 'Final PDF & IFC model handoff for Cantilever Canopy change request.', `${ym}-12`, '17:00:00', '18:00:00', false, 'DEADLINE', 'Client Portal Upload', p1Id],
            ['evt_seed_4', 'Client Design Review', 'Walk through updated Revit sheet revisions and sign off milestone acceptance.', `${ym}-12`, '11:00:00', '12:00:00', false, 'MEETING', 'Teams Link', p1Id],
            ['evt_seed_5', 'Modular Podium Milestone', 'Complete fabrication drawings for splice plate package.', `${ym}-19`, null, null, true, 'MILESTONE', 'Engineering Floor', p2Id],
            ['evt_seed_6', 'Republic Day', 'Office closed for national holiday.', `${ym}-26`, null, null, true, 'HOLIDAY', 'All Offices', null],
        ];
        for (const [id, title, description, eventDate, startTime, endTime, isAllDay, eventType, location, projectId] of events) {
            await db.query(
                `INSERT INTO calendar_events (id, title, description, event_date, start_time, end_time, is_all_day, event_type, location, project_id, created_by)
                 VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'TESTADM/01-26')
                 ON CONFLICT (id) DO NOTHING`,
                [id, title, description, eventDate, startTime, endTime, isAllDay, eventType, location, projectId]
            );
        }
    }

    const { rows: counts } = await db.query(`
        SELECT
            (SELECT COUNT(*)::int FROM users WHERE role = 'ADMIN') AS admins,
            (SELECT COUNT(*)::int FROM users WHERE role = 'EMPLOYEE') AS employees,
            (SELECT COUNT(*)::int FROM clients) AS clients,
            (SELECT COUNT(*)::int FROM projects) AS projects,
            (SELECT COUNT(*)::int FROM change_requests) AS crs,
            (SELECT COUNT(*)::int FROM payout_ledger) AS ledger_rows
    `);

    const summary = counts[0];
    console.log('\nPostgreSQL PMS Seed Complete');
    console.log('─────────────────────────────────────────');
    console.log(`  Admins:           ${summary.admins}`);
    console.log(`  Employees:        ${summary.employees}`);
    console.log(`  Clients:          ${summary.clients}`);
    console.log(`  Projects:         ${summary.projects}`);
    console.log(`  Change Requests:  ${summary.crs}`);
    console.log(`  Payout Ledger:    ${summary.ledger_rows} immutable rows`);
    console.log('─────────────────────────────────────────');
    console.log(`  Quick Logins (password: ${defaultPassword})`);
    console.log('    ADMIN:    admin@credaec.in  (also dhiraj@credaec.in)');
    console.log('    EMPLOYEE: user@credaec.in   (also naresh@credaec.in)\n');

    await db.close();
}

main().catch(async err => {
    console.error('[seed-pg] Failed:', err);
    await db.close().catch(() => {});
    process.exit(1);
});
