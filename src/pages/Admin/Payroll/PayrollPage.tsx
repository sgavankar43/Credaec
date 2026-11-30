import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';

import PayrollHeader from '../../../components/admin/payroll/PayrollHeader';
import PayrollKPIs from '../../../components/admin/payroll/PayrollKPIs';
import PayrollFilters from '../../../components/admin/payroll/PayrollFilters';
import { createDefaultPayrollFilters, type PayrollFilterState } from '../../../services/payrollFilterService';
import PayrollSummaryTab from '../../../components/admin/payroll/PayrollSummaryTab';
import CostBreakdownTab, { type CostingEntry } from '../../../components/admin/payroll/CostBreakdownTab';
import ProjectCostingTab, { type ProjectCosting } from '../../../components/admin/payroll/ProjectCostingTab';
import PayrollExceptionsTab, { type PayrollException } from '../../../components/admin/payroll/PayrollExceptionsTab';
import { apiClient } from '../../../services/apiClient';
import type { PayrollRun, PayrollRecord, TimeEntry, User, Project, TaskCategory } from '../../../types/schema';
import { downloadCsv, csvEscape } from '../../../services/reportData';
import { Clock, Users, Briefcase, AlertTriangle, X } from 'lucide-react';
import { cn } from '../../../lib/utils';
import { useToast } from '../../../hooks/useToast';
import { durationToSeconds } from '../../../lib/duration';

const parsePeriod = (period: string): string => {
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const [mon, year] = period.trim().split(/\s+/);
    const idx = months.indexOf(mon);
    if (idx === -1 || !/^\d{4}$/.test(year)) return '';
    return `${year}-${String(idx + 1).padStart(2, '0')}`;
};

const round2 = (n: number) => Math.round(n * 100) / 100;
const secondsToHours = (seconds: number) => round2(seconds / 3600);

const toCsv = (rows: (string | number)[][]): string =>
    rows.map(r => r.map(csvEscape).join(',')).join('\n');

const PayrollPage: React.FC = () => {
    const { success, info } = useToast();
    const navigate = useNavigate();
    const [currentRun, setCurrentRun] = useState<PayrollRun | null>(null);
    const [records, setRecords] = useState<PayrollRecord[]>([]);
    const [activeTab, setActiveTab] = useState<'SUMMARY' | 'COST_BREAKDOWN' | 'PROJECT_COST' | 'EXCEPTIONS'>('SUMMARY');
    const [selectedIds, setSelectedIds] = useState<string[]>([]);
    const [editingRecord, setEditingRecord] = useState<PayrollRecord | null>(null);
    const [adjustments, setAdjustments] = useState({ overtimeHours: 0, overtimeAmount: 0, bonus: 0, deductions: 0 });

    const [filters, setFilters] = useState<PayrollFilterState>(createDefaultPayrollFilters);
    const [entries, setEntries] = useState<TimeEntry[]>([]);
    const [users, setUsers] = useState<User[]>([]);
    const [rates, setRates] = useState<{ employeeId: string; hourlyRate: number }[]>([]);
    const [projects, setProjects] = useState<Project[]>([]);
    const [categories, setCategories] = useState<TaskCategory[]>([]);

    useEffect(() => {
        Promise.all([
            apiClient.get<TimeEntry[]>('/entries'),
            apiClient.get<User[]>('/users'),
            apiClient.get<{ employeeId: string; hourlyRate: number }[]>('/payroll/rates'),
            apiClient.get<Project[]>('/projects'),
            apiClient.get<TaskCategory[]>('/categories'),
        ]).then(([e, u, r, p, c]) => {
            setEntries(e);
            setUsers(u);
            setRates(r);
            setProjects(p);
            setCategories(c);
        }).catch(() => {});
    }, []);

    const loadPeriodData = async (period: string) => {
        const runs = await apiClient.get<PayrollRun[]>('/payroll/runs');
        const run = runs.find(r => r.period === period);

        if (run) {
            setCurrentRun(run);
            setRecords(await apiClient.get<PayrollRecord[]>(`/payroll/runs/${run.id}/records`));
        } else {
            const newRun = await apiClient.post<PayrollRun>('/payroll/calculate', { period });
            setCurrentRun(newRun);
            setRecords(await apiClient.get<PayrollRecord[]>(`/payroll/runs/${newRun.id}/records`));
        }
    };

    useEffect(() => {
        loadPeriodData(filters.period);
        setSelectedIds([]);
    }, [filters.period]);

    const refreshRecords = async (run: PayrollRun | null) => {
        if (!run) return;
        const runs = await apiClient.get<PayrollRun[]>('/payroll/runs');
        setCurrentRun(runs.find(r => r.id === run.id) || run);
        setRecords(await apiClient.get<PayrollRecord[]>(`/payroll/runs/${run.id}/records`));
    };

    const handleRefresh = () => {
        loadPeriodData(filters.period);
        success('Payroll data refreshed.');
    };

    const handleGenerate = async () => {
        const newRun = await apiClient.post<PayrollRun>('/payroll/calculate', { period: filters.period });
        await refreshRecords(newRun);
        success(`Payroll generated for ${filters.period}`);
    };

    const handleLock = async () => {
        if (currentRun) {
            await apiClient.post(`/payroll/runs/${currentRun.id}/lock`);
            await refreshRecords(currentRun);
            success(`Payroll for ${currentRun.period} locked.`);
        }
    };

    const handleStatusChange = async (recordId: string, status: PayrollRecord['status']) => {
        const updated = await apiClient.put<PayrollRecord>(`/payroll/records/${recordId}`, { status });
        if (updated) {
            await refreshRecords(currentRun);
            success(`${updated.employeeName} marked as ${status === 'PAID' ? 'Paid' : status === 'HOLD' ? 'On Hold' : status}.`);
        }
    };

    const openAdjustmentsModal = (record: PayrollRecord) => {
        setEditingRecord(record);
        setAdjustments({
            overtimeHours: record.overtimeHours,
            overtimeAmount: record.overtimeAmount,
            bonus: record.bonus,
            deductions: record.deductions
        });
    };

    const handleAdjustments = async (recordId: string, adjustments: { overtimeHours: number; overtimeAmount: number; bonus: number; deductions: number }) => {
        const updated = await apiClient.put<PayrollRecord>(`/payroll/records/${recordId}`, adjustments);
        if (updated) {
            await refreshRecords(currentRun);
            success(`Adjustments saved for ${updated.employeeName}. New total: $${updated.totalPayable.toLocaleString()}.`);
        }
    };

    const handleExport = () => {
        if (filteredRecords.length === 0) {
            info('No payroll records to export for the current filters.');
            return;
        }
        const rows: (string | number)[][] = [
            ['Employee ID', 'Employee', 'Designation', 'Department', 'Join Date', 'Total Hrs', 'Approved Hrs', 'Billable Hrs', 'Non-Billable Hrs', 'Rate', 'Base Pay', 'OT Amount', 'Bonus', 'Deductions', 'Total Payable', 'Status'],
            ...filteredRecords.map(r => [
                r.employeeId, r.employeeName, r.designation, r.department, r.joinDate,
                r.totalHours, r.approvedHours, r.billableHours, r.nonBillableHours, r.hourlyRate,
                r.basePay, r.overtimeAmount, r.bonus, r.deductions, r.totalPayable, r.status
            ])
        ];
        downloadCsv(`payroll_${filters.period.replace(/\s/g, '_').toLowerCase()}.csv`, toCsv(rows));
        success(`Exported ${filteredRecords.length} payroll records as CSV.`);
    };

    const handleDownloadSlip = (record: PayrollRecord) => {
        const rows: (string | number)[][] = [
            ['Credence Time Tracker - Payslip'],
            ['Period', currentRun?.period || filters.period],
            [],
            ['Employee', record.employeeName],
            ['Employee ID', record.employeeId],
            ['Designation', record.designation],
            ['Department', record.department],
            ['Join Date', record.joinDate],
            [],
            ['Total Hours', record.totalHours],
            ['Approved Hours', record.approvedHours],
            ['Billable Hours', record.billableHours],
            ['Non-Billable Hours', record.nonBillableHours],
            ['Hourly Rate', record.hourlyRate],
            [],
            ['Base Pay', record.basePay],
            ['Overtime Hours', record.overtimeHours],
            ['Overtime Amount', record.overtimeAmount],
            ['Bonus', record.bonus],
            ['Deductions', record.deductions],
            ['Total Payable', record.totalPayable],
            ['Status', record.status]
        ];
        downloadCsv(`payslip_${record.employeeId.replace(/\//g, '-')}_${(currentRun?.period || filters.period).replace(/\s/g, '_')}.csv`, toCsv(rows));
        success(`Payslip downloaded for ${record.employeeName}.`);
    };

    // --- Derived data from real timesheet entries for the selected period ---
    const periodKey = parsePeriod(filters.period);
    const periodEntries = entries.filter(e => !periodKey || e.date.startsWith(periodKey));

    const rateFor = (userId: string) => rates.find(r => r.employeeId === userId)?.hourlyRate ?? 0;
    const entryStatus = (status: string): CostingEntry['status'] =>
        status === 'APPROVED' || status === 'LOCKED' ? 'APPROVED' : status === 'REJECTED' ? 'REJECTED' : 'PENDING';

    const filteredRecords = records.filter(r => {
        if (filters.department !== 'all' && r.department !== filters.department) return false;
        if (filters.status !== 'ALL' && r.status !== filters.status) return false;
        const q = filters.searchQuery.trim().toLowerCase();
        if (q && !r.employeeName.toLowerCase().includes(q) && !r.employeeId.toLowerCase().includes(q)) return false;
        return true;
    });

    const costingEntries: CostingEntry[] = periodEntries
        .filter(e => (filters.projectId === 'all' || e.projectId === filters.projectId))
        .filter(e => (filters.billingType === 'ALL') || (filters.billingType === 'BILLABLE' ? e.isBillable : !e.isBillable))
        .map(e => {
            const seconds = durationToSeconds(e);
            const hours = secondsToHours(seconds);
            const rate = rateFor(e.userId);
            return {
                id: e.id,
                employeeName: users.find(u => u.id === e.userId)?.name || e.userId,
                date: e.date,
                project: projects.find(p => p.id === e.projectId)?.name || e.projectId,
                category: categories.find(c => c.id === e.categoryId)?.name || e.categoryId,
                hours,
                isBillable: e.isBillable,
                hourlyRate: rate,
                costAmount: round2((seconds / 3600) * rate),
                status: entryStatus(e.status)
            };
        });

    const projectCosting: ProjectCosting[] = projects
        .filter(p => filters.projectId !== 'all' ? p.id === filters.projectId : periodEntries.some(e => e.projectId === p.id))
        .map(p => {
            const projEntries = periodEntries.filter(e => e.projectId === p.id);
            const actualSeconds = projEntries.reduce((sum, e) => sum + durationToSeconds(e), 0);
            const billableSeconds = projEntries.filter(e => e.isBillable).reduce((sum, e) => sum + durationToSeconds(e), 0);
            const actualHours = secondsToHours(actualSeconds);
            const billableHours = secondsToHours(billableSeconds);
            const employeeCost = round2(projEntries.reduce((sum, e) => sum + (durationToSeconds(e) / 3600) * rateFor(e.userId), 0));
            const estBilling = (() => {
                if (p.type === 'INTERNAL') return 0;
                if (p.billingMode === 'FIXED_FEE' && p.budgetAmount) {
                    return p.estimatedHours > 0 ? Math.round(p.budgetAmount * Math.min(1, actualHours / p.estimatedHours)) : 0;
                }
                if (p.rateLogic === 'GLOBAL_PROJECT_RATE' && p.globalRate) {
                    return Math.round(billableHours * p.globalRate);
                }
                return Math.round(projEntries.filter(e => e.isBillable).reduce((sum, e) => {
                    const member = p.teamMembers.find((m: { userId: string; billableRate?: number }) => m.userId === e.userId);
                    return sum + (durationToSeconds(e) / 3600) * (member?.billableRate ?? 0);
                }, 0));
            })();
            return {
                id: p.id,
                projectName: p.name,
                clientName: p.clientName,
                budgetHours: p.estimatedHours,
                actualHours,
                billableHours,
                employeeCost,
                estBilling
            };
        });

    const exceptions: PayrollException[] = [];
    users.forEach(u => {
        const hasEntries = periodEntries.some(e => e.userId === u.id);
        if (hasEntries && !rates.some(r => r.employeeId === u.id)) {
            exceptions.push({
                id: `ex_rate_${u.id}`,
                issueType: 'MISSING_RATE',
                employeeName: u.name,
                date: filters.period,
                project: 'N/A',
                details: 'No hourly cost rate defined for this employee; payroll cost will be calculated as zero.',
                severity: 'HIGH'
            });
        }
    });
    const secondsByDay = new Map<string, number>();
    periodEntries.forEach(e => {
        const key = `${e.userId}|${e.date}`;
        secondsByDay.set(key, (secondsByDay.get(key) || 0) + durationToSeconds(e));
    });
    secondsByDay.forEach((seconds, key) => {
        if (seconds > 12 * 3600) {
            const [userId, date] = key.split('|');
            exceptions.push({
                id: `ex_high_${key.replace(/\|/g, '_')}`,
                issueType: 'HIGH_HOURS',
                employeeName: users.find(u => u.id === userId)?.name || userId,
                date,
                project: 'Multiple',
                details: `Logged ${(seconds / 3600).toFixed(2)} hours in a single day (limit 12).`,
                severity: 'MEDIUM'
            });
        }
    });
    const duplicateCounts = new Map<string, number>();
    periodEntries.forEach(e => {
        const key = `${e.userId}|${e.projectId}|${e.date}|${durationToSeconds(e)}`;
        duplicateCounts.set(key, (duplicateCounts.get(key) || 0) + 1);
    });
    duplicateCounts.forEach((count, key) => {
        if (count > 1) {
            const [userId, projectId, date] = key.split('|');
            exceptions.push({
                id: `ex_dup_${key.replace(/\|/g, '_')}`,
                issueType: 'DUPLICATE_ENTRY',
                employeeName: users.find(u => u.id === userId)?.name || userId,
                date,
                project: projects.find(p => p.id === projectId)?.name || projectId,
                details: `Same employee, project, date and duration logged ${count} times.`,
                severity: 'LOW'
            });
        }
    });

    const handleFixIssue = (issue: PayrollException) => {
        if (issue.issueType === 'MISSING_RATE') {
            info('Redirecting to Settings to define the employee cost rate.');
            navigate('/admin/settings');
        } else {
            info('Redirecting to Timesheets to review the flagged entries.');
            navigate('/admin/timesheets');
        }
    };

    const billableHours = records.reduce((sum, r) => sum + r.billableHours, 0);
    const nonBillableHours = records.reduce((sum, r) => sum + r.nonBillableHours, 0);
    const projectCost = records.reduce((sum, r) => sum + r.billableHours * r.hourlyRate, 0);
    const pendingHours = secondsToHours(periodEntries.filter(e => e.status === 'SUBMITTED').reduce((sum, e) => sum + durationToSeconds(e), 0));

    const visibleSelectedIds = selectedIds.filter(id => filteredRecords.some(r => r.id === id));

    const tabs = [
        { id: 'SUMMARY', label: 'Payroll Summary', icon: Users },
        { id: 'COST_BREAKDOWN', label: 'Employee Cost Breakdown', icon: Clock },
        { id: 'PROJECT_COST', label: 'Project Costing', icon: Briefcase },
        { id: 'EXCEPTIONS', label: 'Exceptions / Issues', icon: AlertTriangle },
    ] as const;

    return (
        <div className="space-y-6">
            <PayrollHeader
                onGenerate={handleGenerate}
                onLock={handleLock}
                onRefresh={handleRefresh}
                onExport={handleExport}
                isLocked={currentRun?.isLocked || false}
            />

            <PayrollKPIs
                data={currentRun}
                approvedHours={currentRun?.totalApprovedHours || 0}
                billableHours={billableHours}
                nonBillableHours={nonBillableHours}
                projectCost={projectCost}
                pendingHours={pendingHours}
            />

            <PayrollFilters
                filters={filters}
                onFilterChange={setFilters}
            />

            {/* Tabs Navigation */}
            <div className="border-b border-slate-200 mb-4">
                <nav className="-mb-px flex space-x-8 overflow-x-auto">
                    {tabs.map((tab) => {
                        const Icon = tab.icon;
                        const isActive = activeTab === tab.id;
                        return (
                            <button
                                key={tab.id}
                                onClick={() => setActiveTab(tab.id)}
                                className={cn(
                                    "whitespace-nowrap pb-4 px-1 border-b-2 font-medium text-sm flex items-center transition-colors",
                                    isActive
                                        ? "border-blue-600 text-blue-600"
                                        : "border-transparent text-slate-500 hover:text-slate-700 hover:border-slate-300"
                                )}
                            >
                                <Icon className={cn("h-4 w-4 mr-2", isActive ? "text-blue-600" : "text-slate-400")} />
                                {tab.label}
                            </button>
                        );
                    })}
                </nav>
            </div>

            {/* Tab Content */}
            {activeTab === 'SUMMARY' && (
                <PayrollSummaryTab
                    data={filteredRecords}
                    selectedIds={visibleSelectedIds}
                    isLocked={currentRun?.isLocked || false}
                    onSelectionChange={setSelectedIds}
                    onStatusChange={handleStatusChange}
                    onEditAdjustments={openAdjustmentsModal}
                    onDownloadSlip={handleDownloadSlip}
                />
            )}

            {activeTab === 'COST_BREAKDOWN' && (
                <CostBreakdownTab data={costingEntries} />
            )}

            {activeTab === 'PROJECT_COST' && (
                <ProjectCostingTab data={projectCosting} />
            )}

            {activeTab === 'EXCEPTIONS' && (
                <PayrollExceptionsTab data={exceptions} onFixIssue={handleFixIssue} />
            )}

            {/* Adjustments Modal */}
            {editingRecord && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40">
                    <div className="bg-white rounded-xl shadow-xl w-full max-w-md max-h-[90vh] overflow-y-auto">
                        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
                            <h3 className="text-base font-semibold text-slate-900">Edit Adjustments</h3>
                            <button onClick={() => setEditingRecord(null)} className="p-1 text-slate-400 hover:text-slate-600">
                                <X className="h-5 w-5" />
                            </button>
                        </div>
                        <div className="px-6 py-4 space-y-4">
                            <div>
                                <p className="text-sm font-medium text-slate-900">{editingRecord.employeeName}</p>
                                <p className="text-xs text-slate-500">{editingRecord.designation} · Base pay ${editingRecord.basePay.toLocaleString()}</p>
                            </div>
                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-xs font-medium text-slate-500 mb-1">Overtime Hours</label>
                                    <input
                                        type="number"
                                        min={0}
                                        value={adjustments.overtimeHours}
                                        onChange={(e) => setAdjustments({ ...adjustments, overtimeHours: Number(e.target.value) })}
                                        className="w-full border border-slate-200 rounded-lg p-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-medium text-slate-500 mb-1">OT Amount ($)</label>
                                    <input
                                        type="number"
                                        min={0}
                                        step="0.01"
                                        value={adjustments.overtimeAmount}
                                        onChange={(e) => setAdjustments({ ...adjustments, overtimeAmount: Number(e.target.value) })}
                                        className="w-full border border-slate-200 rounded-lg p-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-medium text-slate-500 mb-1">Bonus ($)</label>
                                    <input
                                        type="number"
                                        min={0}
                                        step="0.01"
                                        value={adjustments.bonus}
                                        onChange={(e) => setAdjustments({ ...adjustments, bonus: Number(e.target.value) })}
                                        className="w-full border border-slate-200 rounded-lg p-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-medium text-slate-500 mb-1">Deductions ($)</label>
                                    <input
                                        type="number"
                                        min={0}
                                        step="0.01"
                                        value={adjustments.deductions}
                                        onChange={(e) => setAdjustments({ ...adjustments, deductions: Number(e.target.value) })}
                                        className="w-full border border-slate-200 rounded-lg p-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                                    />
                                </div>
                            </div>
                            <div className="flex justify-between items-center bg-slate-50 rounded-lg px-4 py-3">
                                <span className="text-sm text-slate-600">New Total Payable</span>
                                <span className="text-sm font-bold text-slate-900">
                                    ${(editingRecord.basePay + adjustments.overtimeAmount + adjustments.bonus - adjustments.deductions).toLocaleString()}
                                </span>
                            </div>
                        </div>
                        <div className="flex justify-end gap-3 px-6 py-4 border-t border-slate-200">
                            <button onClick={() => setEditingRecord(null)} className="px-4 py-2 border border-slate-200 text-slate-700 rounded-lg text-sm font-medium hover:bg-slate-50">
                                Cancel
                            </button>
                            <button
                                onClick={() => {
                                    handleAdjustments(editingRecord.id, adjustments);
                                    setEditingRecord(null);
                                }}
                                className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700"
                            >
                                Save Adjustments
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default PayrollPage;
