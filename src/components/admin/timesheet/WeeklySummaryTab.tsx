import React, { useMemo, useState } from 'react';
import { CheckCircle, Eye, Lock, XCircle } from 'lucide-react';
import { isWithinInterval, parseISO } from 'date-fns';
import { resolveDateRange } from '../../../utils/dateRange';
import { pmsService } from '../../../services/pmsService';
import { useToast } from '../../../hooks/useToast';
import type { TimeLog, User } from '../../../types/schema';

interface WeeklySummaryTabProps {
    logs: TimeLog[];
    employees: User[];
    filterEmployeeId: string;
    filterProjectId: string;
    filterClientId: string;
    filterBillable: string;
    filterStatus: string;
    dateRange: string;
    onViewDetail: (employeeId: string) => void;
    onRefresh: () => void;
}

function logHours(entry: TimeLog): number {
    if (entry.durationMs && entry.durationMs > 0) return entry.durationMs / 3600000;
    return Number(entry.hoursLogged || 0);
}

const WeeklySummaryTab: React.FC<WeeklySummaryTabProps> = ({
    logs,
    employees,
    filterEmployeeId,
    filterProjectId,
    filterClientId,
    filterBillable,
    filterStatus,
    dateRange,
    onViewDetail,
    onRefresh,
}) => {
    const { success, info, error } = useToast();
    const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

    const range = dateRange === 'all' ? null : resolveDateRange(dateRange);

    const filteredLogs = useMemo(() => {
        return logs.filter((entry) => {
            if (filterEmployeeId !== 'all' && entry.employeeId !== filterEmployeeId) return false;
            if (filterProjectId === 'OTHER' && entry.projectId !== null) return false;
            if (filterProjectId !== 'all' && filterProjectId !== 'OTHER' && entry.projectId !== filterProjectId) return false;
            if (filterClientId !== 'all' && entry.clientId !== filterClientId) return false;
            if (filterBillable === 'BILLABLE' && !entry.isBillable) return false;
            if (filterBillable === 'NON_BILLABLE' && entry.isBillable) return false;
            if (filterStatus !== 'all' && entry.status !== filterStatus) return false;
            if (range && entry.loggedDate) {
                if (!isWithinInterval(parseISO(entry.loggedDate), { start: range.start, end: range.end })) {
                    return false;
                }
            }
            return true;
        });
    }, [logs, filterEmployeeId, filterProjectId, filterClientId, filterBillable, filterStatus, range]);

    const hasFilters =
        filterEmployeeId !== 'all' ||
        filterProjectId !== 'all' ||
        filterClientId !== 'all' ||
        filterBillable !== 'all' ||
        filterStatus !== 'all';

    const summaries = useMemo(() => {
        return employees
            .map((emp) => {
                const userEntries = filteredLogs.filter((e) => e.employeeId === emp.id);
                const totalHours = userEntries.reduce((s, e) => s + logHours(e), 0);
                const billableHours = userEntries.filter((e) => e.isBillable).reduce((s, e) => s + logHours(e), 0);
                const nonBillableHours = totalHours - billableHours;
                const manualPending = userEntries.filter((e) => e.source === 'MANUAL' && e.status === 'SUBMITTED').length;

                let status = 'NO_ENTRIES';
                if (userEntries.length > 0) {
                    if (userEntries.some((e) => e.status === 'REJECTED')) status = 'REJECTED';
                    else if (userEntries.every((e) => e.status === 'LOCKED')) status = 'LOCKED';
                    else if (userEntries.every((e) => e.status === 'APPROVED' || e.status === 'LOCKED')) status = 'APPROVED';
                    else if (userEntries.some((e) => e.status === 'SUBMITTED')) status = 'SUBMITTED';
                    else status = 'DRAFT';
                }

                return {
                    id: emp.id,
                    name: emp.name,
                    employeeCode: emp.employeeCode,
                    department: emp.department || '',
                    avatarInitials: emp.avatarInitials,
                    totalHours,
                    billableHours,
                    nonBillableHours,
                    manualPending,
                    entryCount: userEntries.length,
                    status,
                };
            })
            .filter((row) => !hasFilters || row.entryCount > 0);
    }, [employees, filteredLogs, hasFilters]);

    const toggleOne = (id: string) => {
        const next = new Set(selectedIds);
        if (next.has(id)) next.delete(id);
        else next.add(id);
        setSelectedIds(next);
    };

    const toggleAll = () => {
        if (selectedIds.size === summaries.length && summaries.length > 0) {
            setSelectedIds(new Set());
        } else {
            setSelectedIds(new Set(summaries.map((s) => s.id)));
        }
    };

    const updateEmployeeEntries = async (employeeId: string, name: string, status: 'APPROVED' | 'REJECTED') => {
        const openIds = filteredLogs
            .filter((e) => e.employeeId === employeeId && e.status !== 'APPROVED' && e.status !== 'LOCKED')
            .map((e) => e.id);
        if (openIds.length === 0) {
            info(`No open entries for ${name}.`);
            return;
        }
        try {
            await pmsService.bulkUpdateTimeLogStatus(openIds, status);
            success(`${status === 'APPROVED' ? 'Approved' : 'Rejected'} ${openIds.length} entr${openIds.length === 1 ? 'y' : 'ies'} for ${name}.`);
            onRefresh();
        } catch {
            error('Failed to update entry statuses.');
        }
    };

    const handleBulk = async (status: 'APPROVED' | 'LOCKED') => {
        const ids = filteredLogs
            .filter((e) => selectedIds.has(e.employeeId) && (status === 'LOCKED' ? e.status !== 'LOCKED' : e.status !== 'APPROVED' && e.status !== 'LOCKED'))
            .map((e) => e.id);
        if (ids.length === 0) {
            info(`No eligible entries to ${status === 'LOCKED' ? 'lock' : 'approve'}.`);
            return;
        }
        try {
            await pmsService.bulkUpdateTimeLogStatus(ids, status);
            success(`${status === 'LOCKED' ? 'Locked' : 'Approved'} ${ids.length} entr${ids.length === 1 ? 'y' : 'ies'}.`);
            setSelectedIds(new Set());
            onRefresh();
        } catch {
            error('Bulk update failed.');
        }
    };

    const renderStatusChip = (status: string) => {
        switch (status) {
            case 'APPROVED':
                return <span className="erp-chip erp-chip-success">Approved</span>;
            case 'LOCKED':
                return (
                    <span className="erp-chip erp-chip-neutral">
                        <Lock className="w-3 h-3" />
                        Locked
                    </span>
                );
            case 'SUBMITTED':
                return <span className="erp-chip erp-chip-warning">Pending verification</span>;
            case 'REJECTED':
                return <span className="erp-chip erp-chip-error">Rejected</span>;
            case 'DRAFT':
                return <span className="erp-chip erp-chip-neutral">Draft</span>;
            default:
                return <span className="text-xs text-muted-ink">No entries</span>;
        }
    };

    return (
        <div>
            {selectedIds.size > 0 && (
                <div className="px-4 py-2.5 bg-paper-2 border-b border-rule flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-medium text-ink">
                        {selectedIds.size} employee{selectedIds.size === 1 ? '' : 's'} selected
                    </span>
                    <div className="flex items-center gap-2">
                        <button type="button" onClick={() => handleBulk('APPROVED')} className="erp-btn erp-btn-secondary min-h-[30px] text-xs">
                            <CheckCircle className="w-3.5 h-3.5 text-success" />
                            Approve open
                        </button>
                        <button type="button" onClick={() => handleBulk('LOCKED')} className="erp-btn erp-btn-secondary min-h-[30px] text-xs">
                            <Lock className="w-3.5 h-3.5 text-signal-ink" />
                            Lock entries
                        </button>
                    </div>
                </div>
            )}

            <div className="overflow-x-auto">
                <table className="erp-table">
                    <thead>
                        <tr>
                            <th className="w-10 text-center">
                                <input
                                    type="checkbox"
                                    aria-label="Select all employees"
                                    checked={summaries.length > 0 && selectedIds.size === summaries.length}
                                    onChange={toggleAll}
                                    className="rounded border-rule-2 text-accent focus:ring-focus"
                                />
                            </th>
                            <th>Employee</th>
                            <th className="text-right">Total hours</th>
                            <th className="text-right">Billable</th>
                            <th className="text-right">Non-billable</th>
                            <th>Pending manual</th>
                            <th>Status</th>
                            <th className="text-right">Actions</th>
                        </tr>
                    </thead>
                    <tbody>
                        {summaries.length > 0 ? (
                            summaries.map((row) => (
                                <tr key={row.id}>
                                    <td className="text-center">
                                        <input
                                            type="checkbox"
                                            aria-label={`Select ${row.name}`}
                                            checked={selectedIds.has(row.id)}
                                            onChange={() => toggleOne(row.id)}
                                            className="rounded border-rule-2 text-accent focus:ring-focus"
                                        />
                                    </td>
                                    <td>
                                        <div className="flex items-center gap-2.5">
                                            <div className="h-8 w-8 rounded-input bg-paper-3 border border-rule flex items-center justify-center text-xs font-semibold text-ink shrink-0">
                                                {row.avatarInitials}
                                            </div>
                                            <div className="min-w-0">
                                                <div className="font-medium text-ink truncate">{row.name}</div>
                                                <div className="text-xs text-muted-ink font-mono">
                                                    {row.employeeCode || row.department || '—'}
                                                </div>
                                            </div>
                                        </div>
                                    </td>
                                    <td className="text-right font-mono font-medium text-ink num">
                                        {row.totalHours.toFixed(2)} h
                                    </td>
                                    <td className="text-right font-mono text-success num">
                                        {row.billableHours.toFixed(2)} h
                                    </td>
                                    <td className="text-right font-mono text-muted-ink num">
                                        {row.nonBillableHours.toFixed(2)} h
                                    </td>
                                    <td className="num">
                                        {row.manualPending > 0 ? (
                                            <span className="erp-chip erp-chip-warning">{row.manualPending} awaiting</span>
                                        ) : (
                                            <span className="text-xs text-muted-ink">0</span>
                                        )}
                                    </td>
                                    <td>{renderStatusChip(row.status)}</td>
                                    <td className="text-right">
                                        <div className="inline-flex items-center gap-1">
                                            <button
                                                type="button"
                                                onClick={() => onViewDetail(row.id)}
                                                className="p-1.5 rounded-input text-muted-ink hover:text-accent hover:bg-paper-3 transition-colors"
                                                title="View detail"
                                            >
                                                <Eye className="w-4 h-4" />
                                            </button>
                                            {row.status !== 'APPROVED' && row.status !== 'LOCKED' && row.entryCount > 0 && (
                                                <>
                                                    <button
                                                        type="button"
                                                        onClick={() => updateEmployeeEntries(row.id, row.name, 'APPROVED')}
                                                        className="p-1.5 rounded-input text-muted-ink hover:text-success hover:bg-paper-3 transition-colors"
                                                        title="Approve open entries"
                                                    >
                                                        <CheckCircle className="w-4 h-4" />
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => updateEmployeeEntries(row.id, row.name, 'REJECTED')}
                                                        className="p-1.5 rounded-input text-muted-ink hover:text-error hover:bg-paper-3 transition-colors"
                                                        title="Reject open entries"
                                                    >
                                                        <XCircle className="w-4 h-4" />
                                                    </button>
                                                </>
                                            )}
                                        </div>
                                    </td>
                                </tr>
                            ))
                        ) : (
                            <tr>
                                <td colSpan={8} className="text-center py-10 text-sm text-muted-ink">
                                    No employee timesheets match the current filters.
                                </td>
                            </tr>
                        )}
                    </tbody>
                </table>
            </div>
        </div>
    );
};

export default WeeklySummaryTab;
