import { endOfDay, format, isWithinInterval, startOfDay } from 'date-fns';
import { resolveDateRange } from '../utils/dateRange';
import type { TimeEntry } from '../types/schema';
import { mockBackend } from './mockBackend';

export type ReportTabId = 'productivity' | 'projects' | 'clients' | 'categories' | 'approvals';

export interface ReportsFilters {
    dateRange: string; // 'today' | 'this-week' | 'last-week' | 'this-month' | 'last-month' | 'custom'
    startDate: string; // yyyy-MM-dd, used when dateRange === 'custom'
    endDate: string;
    clientId: string; // '' = all
    projectId: string; // '' = all
    employeeId: string; // '' = all
    categoryId: string; // '' = all
    status: string; // 'all' | 'approved' | 'submitted' | 'rejected' | 'locked' | 'draft'
    billableOnly: boolean;
    nonBillableOnly: boolean;
}

export const DEFAULT_REPORT_FILTERS: ReportsFilters = {
    dateRange: 'this-month',
    startDate: '',
    endDate: '',
    clientId: '',
    projectId: '',
    employeeId: '',
    categoryId: '',
    status: 'all',
    billableOnly: false,
    nonBillableOnly: false,
};

export type EntryGroupStatus = 'NO_ENTRIES' | 'REJECTED' | 'APPROVED' | 'SUBMITTED' | 'LOCKED' | 'DRAFT';

export const computeEntryGroupStatus = (entries: TimeEntry[]): EntryGroupStatus => {
    if (entries.length === 0) return 'NO_ENTRIES';
    if (entries.some(e => e.status === 'REJECTED')) return 'REJECTED';
    const allClosed = entries.every(e => e.status === 'APPROVED' || e.status === 'LOCKED');
    if (allClosed) return entries.some(e => e.status === 'APPROVED') ? 'APPROVED' : 'LOCKED';
    if (entries.some(e => e.status === 'SUBMITTED')) return 'SUBMITTED';
    return 'DRAFT';
};

export interface EmployeeReportRow {
    id: string;
    name: string;
    initials: string;
    department: string;
    totalMinutes: number;
    billableMinutes: number;
    nonBillableMinutes: number;
    utilization: number;
    projectCount: number;
    entryCount: number;
    status: EntryGroupStatus;
}

export interface ProjectReportRow {
    id: string;
    name: string;
    code: string;
    clientId: string;
    clientName: string;
    status: string;
    currency: string;
    estimatedHours: number;
    usedHours: number;
    usedPct: number;
    budgetAmount?: number;
    teamSize: number;
    rangeMinutes: number;
    rangeBillableMinutes: number;
    rangeRevenue: number;
    rate: number;
    isInternal: boolean;
}

export interface ClientReportRow {
    id: string;
    name: string;
    currency: string;
    status: string;
    totalProjects: number;
    activeProjects: number;
    rangeMinutes: number;
    rangeBillableMinutes: number;
    rangeProjects: number;
    invoiced: number;
    paid: number;
    outstanding: number;
    invoiceCount: number;
}

export interface CategoryReportRow {
    id: string;
    name: string;
    isBillable: boolean;
    color: string;
    totalMinutes: number;
    billableMinutes: number;
    nonBillableMinutes: number;
    topProject: string;
    entryCount: number;
}

export interface ApprovalReportRow {
    employeeId: string;
    employeeName: string;
    initials: string;
    rangeLabel: string;
    submittedOn: string;
    hours: number;
    status: EntryGroupStatus;
    approvedBy: string;
    remarks: string;
    entryCount: number;
    openEntryIds: string[];
    rejectedCount: number;
    proofMissing: number;
}

export interface ReportTotals {
    totalMinutes: number;
    billableMinutes: number;
    nonBillableMinutes: number;
    utilization: number;
    employeeCount: number;
    projectCount: number;
    categoryCount: number;
    entryCount: number;
}

export interface ReportFinanceSummary {
    usdInvoiced: number;
    usdOutstanding: number;
    inrInvoiced: number;
    inrOutstanding: number;
    activeClients: number;
    totalClients: number;
    activeProjects: number;
    totalProjects: number;
}

export interface ReportDataset {
    rangeLabel: string;
    entries: TimeEntry[];
    employees: EmployeeReportRow[];
    projects: ProjectReportRow[];
    clients: ClientReportRow[];
    categories: CategoryReportRow[];
    approvals: ApprovalReportRow[];
    totals: ReportTotals;
    prevTotals: ReportTotals;
    finance: ReportFinanceSummary;
}

const DAY_MS = 24 * 60 * 60 * 1000;

const CATEGORY_COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#8b5cf6', '#0ea5e9', '#ef4444', '#64748b', '#14b8a6'];

const STATUS_FILTER_MAP: Record<string, TimeEntry['status']> = {
    approved: 'APPROVED',
    submitted: 'SUBMITTED',
    rejected: 'REJECTED',
    locked: 'LOCKED',
    draft: 'DRAFT',
};

// date strings are yyyy-MM-dd; parse as local dates so day boundaries stay correct
const parseDateLocal = (iso: string): Date => {
    const [y, m, d] = iso.split('-').map(Number);
    return new Date(y, (m || 1) - 1, d || 1);
};

interface DateInterval {
    start: Date;
    end: Date;
}

const resolveFilterInterval = (filters: ReportsFilters): { current: DateInterval; previous: DateInterval | null; label: string } => {
    if (filters.dateRange === 'custom' && filters.startDate && filters.endDate) {
        let start = startOfDay(parseDateLocal(filters.startDate));
        let end = endOfDay(parseDateLocal(filters.endDate));
        if (start.getTime() > end.getTime()) [start, end] = [end, start];
        const lenMs = end.getTime() - start.getTime();
        const prevEnd = endOfDay(new Date(start.getTime() - DAY_MS));
        const prevStart = startOfDay(new Date(prevEnd.getTime() - lenMs));
        return {
            current: { start, end },
            previous: { start: prevStart, end: prevEnd },
            label: `${format(start, 'MMM d')} - ${format(end, 'MMM d, yyyy')}`,
        };
    }
    const key = filters.dateRange === 'custom' ? 'this-month' : filters.dateRange;
    const info = resolveDateRange(key);
    const prev = resolveDateRange(key, 1);
    return { current: { start: info.start, end: info.end }, previous: { start: prev.start, end: prev.end }, label: info.label };
};

const sumMinutes = (list: TimeEntry[]): number => list.reduce((sum, e) => sum + e.durationMinutes, 0);
const sumBillableMinutes = (list: TimeEntry[]): number =>
    list.filter(e => e.isBillable).reduce((sum, e) => sum + e.durationMinutes, 0);

export const buildReportDataset = (filters: ReportsFilters): ReportDataset => {
    const projects = mockBackend.getProjects();
    const users = mockBackend.getUsers();
    const categories = mockBackend.getTaskCategories();
    const clients = mockBackend.getClients();
    const invoices = mockBackend.getInvoices();
    const allEntries = mockBackend.getEntries();

    const projectMap = new Map(projects.map(p => [p.id, p]));
    const userMap = new Map(users.map(u => [u.id, u]));
    const categoryMap = new Map(categories.map(c => [c.id, c]));

    const statusFilter = STATUS_FILTER_MAP[filters.status];

    const matchesNonDateFilters = (e: TimeEntry): boolean => {
        if (filters.employeeId && e.userId !== filters.employeeId) return false;
        if (filters.projectId && e.projectId !== filters.projectId) return false;
        if (filters.categoryId && e.categoryId !== filters.categoryId) return false;
        if (filters.clientId) {
            const project = projectMap.get(e.projectId);
            if (!project || project.clientId !== filters.clientId) return false;
        }
        if (statusFilter && e.status !== statusFilter) return false;
        if (filters.billableOnly && !filters.nonBillableOnly && !e.isBillable) return false;
        if (filters.nonBillableOnly && !filters.billableOnly && e.isBillable) return false;
        return true;
    };

    const { current, previous, label } = resolveFilterInterval(filters);

    const entries = allEntries.filter(e => isWithinInterval(parseDateLocal(e.date), current) && matchesNonDateFilters(e));
    const prevEntries = previous
        ? allEntries.filter(e => isWithinInterval(parseDateLocal(e.date), previous) && matchesNonDateFilters(e))
        : [];

    const groupBy = (list: TimeEntry[], keyFn: (e: TimeEntry) => string): Map<string, TimeEntry[]> => {
        const map = new Map<string, TimeEntry[]>();
        list.forEach(e => {
            const group = map.get(keyFn(e)) || [];
            group.push(e);
            map.set(keyFn(e), group);
        });
        return map;
    };

    const employees: EmployeeReportRow[] = [...groupBy(entries, e => e.userId).entries()]
        .map(([userId, list]) => {
            const user = userMap.get(userId);
            const totalMinutes = sumMinutes(list);
            const billableMinutes = sumBillableMinutes(list);
            return {
                id: userId,
                name: user?.name || userId,
                initials: user?.avatarInitials || (user?.name || userId).substring(0, 2).toUpperCase(),
                department: user?.department || '',
                totalMinutes,
                billableMinutes,
                nonBillableMinutes: totalMinutes - billableMinutes,
                utilization: totalMinutes > 0 ? Math.round((billableMinutes / totalMinutes) * 100) : 0,
                projectCount: new Set(list.map(e => e.projectId)).size,
                entryCount: list.length,
                status: computeEntryGroupStatus(list),
            };
        })
        .sort((a, b) => b.totalMinutes - a.totalMinutes);

    const projectRows: ProjectReportRow[] = [...groupBy(entries, e => e.projectId).entries()]
        .map(([projectId, list]) => {
            const project = projectMap.get(projectId);
            const totalMinutes = sumMinutes(list);
            const billableMinutes = sumBillableMinutes(list);
            const rates = (project?.teamMembers || [])
                .map(m => m.billableRate)
                .filter((r): r is number => typeof r === 'number');
            const rate = project?.globalRate ?? (rates.length > 0 ? Math.round(rates.reduce((s, r) => s + r, 0) / rates.length) : 0);
            const isInternal = project?.type === 'INTERNAL';
            return {
                id: projectId,
                name: project?.name || projectId,
                code: project?.code || '',
                clientId: project?.clientId || '',
                clientName: project?.clientName || '',
                status: project?.status || 'ACTIVE',
                currency: project?.currency || 'USD',
                estimatedHours: project?.estimatedHours || 0,
                usedHours: project?.usedHours || 0,
                usedPct: project && project.estimatedHours > 0 ? Math.round((project.usedHours / project.estimatedHours) * 100) : 0,
                budgetAmount: project?.budgetAmount,
                teamSize: project?.teamMembers.length || 0,
                rangeMinutes: totalMinutes,
                rangeBillableMinutes: billableMinutes,
                rangeRevenue: isInternal ? 0 : Math.round((billableMinutes / 60) * rate),
                rate,
                isInternal,
            };
        })
        .sort((a, b) => b.rangeMinutes - a.rangeMinutes);

    const entryAggByClient = new Map<string, { minutes: number; billable: number; projectIds: Set<string> }>();
    entries.forEach(e => {
        const project = projectMap.get(e.projectId);
        if (!project) return;
        const agg = entryAggByClient.get(project.clientId) || { minutes: 0, billable: 0, projectIds: new Set<string>() };
        agg.minutes += e.durationMinutes;
        if (e.isBillable) agg.billable += e.durationMinutes;
        agg.projectIds.add(project.id);
        entryAggByClient.set(project.clientId, agg);
    });

    const buildClientRow = (id: string, name: string, currency: string, status: string): ClientReportRow => {
        const agg = entryAggByClient.get(id);
        const clientInvoices = invoices.filter(i => i.clientId === id && i.status !== 'DRAFT' && i.status !== 'CANCELLED');
        return {
            id,
            name,
            currency,
            status,
            totalProjects: projects.filter(p => p.clientId === id).length,
            activeProjects: projects.filter(p => p.clientId === id && p.status === 'ACTIVE').length,
            rangeMinutes: agg?.minutes || 0,
            rangeBillableMinutes: agg?.billable || 0,
            rangeProjects: agg?.projectIds.size || 0,
            invoiced: clientInvoices.reduce((s, i) => s + i.totalAmount, 0),
            paid: clientInvoices.reduce((s, i) => s + i.paidAmount, 0),
            outstanding: clientInvoices.reduce((s, i) => s + i.balanceAmount, 0),
            invoiceCount: clientInvoices.length,
        };
    };

    const clientRows: ClientReportRow[] = clients.map(c => buildClientRow(c.id, c.name, c.currency, c.status));
    if (entryAggByClient.has('internal')) {
        clientRows.push(buildClientRow('internal', 'Credence Internal', 'USD', 'ACTIVE'));
    }

    const categoryRows: CategoryReportRow[] = [...groupBy(entries, e => e.categoryId).entries()]
        .sort((a, b) => sumMinutes(b[1]) - sumMinutes(a[1]))
        .map(([categoryId, list], index) => {
            const category = categoryMap.get(categoryId);
            const totalMinutes = sumMinutes(list);
            const billableMinutes = sumBillableMinutes(list);
            const minutesByProject = new Map<string, number>();
            list.forEach(e => minutesByProject.set(e.projectId, (minutesByProject.get(e.projectId) || 0) + e.durationMinutes));
            const topProjectId = [...minutesByProject.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
            return {
                id: categoryId,
                name: category?.name || categoryId,
                isBillable: category ? category.isBillable : list.some(e => e.isBillable),
                color: CATEGORY_COLORS[index % CATEGORY_COLORS.length],
                totalMinutes,
                billableMinutes,
                nonBillableMinutes: totalMinutes - billableMinutes,
                topProject: projectMap.get(topProjectId || '')?.name || '-',
                entryCount: list.length,
            };
        });

    const approvalOrder: Record<string, number> = { SUBMITTED: 0, REJECTED: 1, DRAFT: 2, APPROVED: 3, LOCKED: 4, NO_ENTRIES: 5 };
    const approvals: ApprovalReportRow[] = [...groupBy(entries, e => e.userId).entries()]
        .map(([userId, list]) => {
            const user = userMap.get(userId);
            const totalMinutes = sumMinutes(list);
            const status = computeEntryGroupStatus(list);
            const openEntryIds = list.filter(e => e.status !== 'APPROVED' && e.status !== 'LOCKED').map(e => e.id);
            const rejectedCount = list.filter(e => e.status === 'REJECTED').length;
            const proofMissing = list.filter(e => e.isBillable && !e.proofUrl).length;
            const lastDate = [...list.map(e => e.date)].sort().reverse()[0];
            const remarks = rejectedCount > 0
                ? `${rejectedCount} rejected ${rejectedCount === 1 ? 'entry' : 'entries'}`
                : proofMissing > 0
                    ? `Missing proof on ${proofMissing} billable ${proofMissing === 1 ? 'entry' : 'entries'}`
                    : '-';
            return {
                employeeId: userId,
                employeeName: user?.name || userId,
                initials: user?.avatarInitials || '??',
                rangeLabel: label,
                submittedOn: status === 'DRAFT' ? '-' : lastDate ? format(parseDateLocal(lastDate), 'MMM d') : '-',
                hours: Math.round((totalMinutes / 60) * 10) / 10,
                status,
                approvedBy: status === 'APPROVED' || status === 'LOCKED' ? 'Admin' : '-',
                remarks,
                entryCount: list.length,
                openEntryIds,
                rejectedCount,
                proofMissing,
            };
        })
        .sort((a, b) => (approvalOrder[a.status] ?? 9) - (approvalOrder[b.status] ?? 9));

    const buildTotals = (list: TimeEntry[]): ReportTotals => {
        const totalMinutes = sumMinutes(list);
        const billableMinutes = sumBillableMinutes(list);
        return {
            totalMinutes,
            billableMinutes,
            nonBillableMinutes: totalMinutes - billableMinutes,
            utilization: totalMinutes > 0 ? Math.round((billableMinutes / totalMinutes) * 100) : 0,
            employeeCount: new Set(list.map(e => e.userId)).size,
            projectCount: new Set(list.map(e => e.projectId)).size,
            categoryCount: new Set(list.map(e => e.categoryId)).size,
            entryCount: list.length,
        };
    };

    const billableInvoices = invoices.filter(i => i.status !== 'DRAFT' && i.status !== 'CANCELLED');
    const finance: ReportFinanceSummary = {
        usdInvoiced: billableInvoices.filter(i => i.currency === 'USD').reduce((s, i) => s + i.totalAmount, 0),
        usdOutstanding: billableInvoices.filter(i => i.currency === 'USD').reduce((s, i) => s + i.balanceAmount, 0),
        inrInvoiced: billableInvoices.filter(i => i.currency === 'INR').reduce((s, i) => s + i.totalAmount, 0),
        inrOutstanding: billableInvoices.filter(i => i.currency === 'INR').reduce((s, i) => s + i.balanceAmount, 0),
        activeClients: clients.filter(c => c.status === 'ACTIVE').length,
        totalClients: clients.length,
        activeProjects: projects.filter(p => p.status === 'ACTIVE').length,
        totalProjects: projects.length,
    };

    return {
        rangeLabel: label,
        entries,
        employees,
        projects: projectRows,
        clients: clientRows,
        categories: categoryRows,
        approvals,
        totals: buildTotals(entries),
        prevTotals: buildTotals(prevEntries),
        finance,
    };
};

export const formatHours = (minutes: number): string => {
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    if (h === 0) return `${m}m`;
    return m === 0 ? `${h}h` : `${h}h ${m}m`;
};

export const formatHoursDecimal = (minutes: number): string => `${(minutes / 60).toFixed(1)}h`;

export const formatMoney = (amount: number, currency: string): string =>
    currency === 'INR' ? `₹${Math.round(amount).toLocaleString('en-IN')}` : `$${Math.round(amount).toLocaleString('en-US')}`;

export const csvEscape = (value: string | number): string => `"${String(value).replace(/"/g, '""')}"`;

export const buildReportCsv = (tab: ReportTabId, dataset: ReportDataset): { filename: string; csv: string } => {
    const stamp = dataset.rangeLabel.replace(/[^\w]+/g, '_').replace(/^_+|_+$/g, '');
    let name: string;
    let rows: (string | number)[][];
    switch (tab) {
        case 'projects':
            name = 'project_performance';
            rows = [
                ['Project', 'Code', 'Client', 'Status', 'Estimated Hours', 'Hours in Period', 'Billable in Period', 'Hours to Date', 'Budget Used %', 'Team Size'],
                ...dataset.projects.map(p => [p.name, p.code, p.clientName, p.status, p.estimatedHours, (p.rangeMinutes / 60).toFixed(2), (p.rangeBillableMinutes / 60).toFixed(2), p.usedHours, p.usedPct, p.teamSize]),
            ];
            break;
        case 'clients':
            name = 'client_summary';
            rows = [
                ['Client', 'Currency', 'Projects', 'Active Projects', 'Billable Hours in Period', 'Invoiced to Date', 'Paid to Date', 'Outstanding', 'Status'],
                ...dataset.clients.map(c => [c.name, c.currency, c.totalProjects, c.activeProjects, (c.rangeBillableMinutes / 60).toFixed(2), c.invoiced, c.paid, c.outstanding, c.status]),
            ];
            break;
        case 'categories':
            name = 'category_breakdown';
            rows = [
                ['Category', 'Billable Category', 'Total Hours', 'Billable Hours', 'Non-Billable Hours', 'Entries', 'Top Project'],
                ...dataset.categories.map(c => [c.name, c.isBillable ? 'Yes' : 'No', (c.totalMinutes / 60).toFixed(2), (c.billableMinutes / 60).toFixed(2), (c.nonBillableMinutes / 60).toFixed(2), c.entryCount, c.topProject]),
            ];
            break;
        case 'approvals':
            name = 'timesheet_approvals';
            rows = [
                ['Employee', 'Period', 'Submitted On', 'Hours', 'Status', 'Approved By', 'Entries', 'Remarks'],
                ...dataset.approvals.map(a => [a.employeeName, a.rangeLabel, a.submittedOn, a.hours, a.status, a.approvedBy, a.entryCount, a.remarks]),
            ];
            break;
        case 'productivity':
        default:
            name = 'employee_productivity';
            rows = [
                ['Employee', 'Department', 'Total Hours', 'Billable Hours', 'Non-Billable Hours', 'Utilization %', 'Active Projects', 'Entries', 'Status'],
                ...dataset.employees.map(e => [e.name, e.department, (e.totalMinutes / 60).toFixed(2), (e.billableMinutes / 60).toFixed(2), (e.nonBillableMinutes / 60).toFixed(2), e.utilization, e.projectCount, e.entryCount, e.status]),
            ];
    }
    return { filename: `${name}_${stamp || 'report'}.csv`, csv: rows.map(r => r.map(csvEscape).join(',')).join('\n') };
};

export const downloadCsv = (filename: string, csv: string): void => {
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(url);
};
