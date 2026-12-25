import React, { useMemo } from 'react';
import { CheckCircle, Clock, Lock, XCircle } from 'lucide-react';
import { format, isWithinInterval, parseISO } from 'date-fns';
import { resolveDateRange } from '../../../utils/dateRange';
import { formatDuration } from '../../../lib/duration';
import { pmsService } from '../../../services/pmsService';
import { useToast } from '../../../hooks/useToast';
import type { TimeLog } from '../../../types/schema';

interface TimeLogsTabProps {
    logs: TimeLog[];
    filterEmployeeId: string;
    filterProjectId: string;
    filterClientId: string;
    filterBillable: string;
    filterStatus: string;
    dateRange: string;
    onRefresh: () => void;
}

const TimeLogsTab: React.FC<TimeLogsTabProps> = ({
    logs,
    filterEmployeeId,
    filterProjectId,
    filterClientId,
    filterBillable,
    filterStatus,
    dateRange,
    onRefresh,
}) => {
    const { success, error } = useToast();
    const range = dateRange === 'all' ? null : resolveDateRange(dateRange);

    const filteredLogs = useMemo(() => {
        return logs
            .filter((entry) => {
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
            })
            .sort((a, b) => b.loggedDate.localeCompare(a.loggedDate));
    }, [logs, filterEmployeeId, filterProjectId, filterClientId, filterBillable, filterStatus, range]);

    const handleStatus = async (entry: TimeLog, status: 'APPROVED' | 'REJECTED') => {
        try {
            await pmsService.updateTimeLog(entry.id, { status });
            success(`Entry ${status === 'APPROVED' ? 'approved' : 'rejected'}.`);
            onRefresh();
        } catch {
            error('Failed to update entry status.');
        }
    };

    const handleToggleBillable = async (entry: TimeLog) => {
        const nextBillable = !entry.isBillable;
        try {
            await pmsService.updateTimeLog(entry.id, {
                isBillable: nextBillable,
                workCategory: nextBillable ? 'BILLABLE' : 'NON_BILLABLE',
            });
            success(`Marked as ${nextBillable ? 'billable' : 'non-billable'}.`);
            onRefresh();
        } catch {
            error('Failed to update billing category.');
        }
    };

    const renderStatus = (status: string) => {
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
                return <span className="erp-chip erp-chip-warning">Pending</span>;
            case 'REJECTED':
                return <span className="erp-chip erp-chip-error">Rejected</span>;
            default:
                return <span className="erp-chip erp-chip-neutral">Draft</span>;
        }
    };

    return (
        <div className="overflow-x-auto">
            <table className="erp-table">
                <thead>
                    <tr>
                        <th>Date</th>
                        <th>Employee</th>
                        <th>Project &amp; stream</th>
                        <th>Category</th>
                        <th>Source</th>
                        <th className="text-right">Duration</th>
                        <th>Notes</th>
                        <th>Status</th>
                        <th className="text-right">Actions</th>
                    </tr>
                </thead>
                <tbody>
                    {filteredLogs.length > 0 ? (
                        filteredLogs.map((log) => {
                            const sec =
                                log.durationMs && log.durationMs > 0
                                    ? Math.round(log.durationMs / 1000)
                                    : Math.round(Number(log.hoursLogged || 0) * 3600);
                            return (
                                <tr key={log.id}>
                                    <td className="whitespace-nowrap text-muted-ink">
                                        {log.loggedDate ? format(parseISO(log.loggedDate), 'MMM dd, yyyy') : '—'}
                                    </td>
                                    <td className="font-medium text-ink whitespace-nowrap">
                                        {log.employeeName || log.employeeId}
                                    </td>
                                    <td>
                                        <div className="font-medium text-ink">
                                            {log.projectCode ? `${log.projectCode}: ` : ''}
                                            {log.projectTitle || 'Other'}
                                        </div>
                                        <div className="text-xs text-muted-ink">
                                            {log.taskCategoryName ? `${log.taskCategoryName} · ` : ''}
                                            {log.workType === 'CHANGE_REQUEST'
                                                ? `Change request${log.changeRequestTitle ? `: ${log.changeRequestTitle}` : ''}`
                                                : log.workType === 'OTHER'
                                                  ? 'Other'
                                                  : 'Baseline'}
                                        </div>
                                    </td>
                                    <td>
                                        <button
                                            type="button"
                                            disabled={log.status === 'LOCKED'}
                                            onClick={() => handleToggleBillable(log)}
                                            className={`erp-chip transition-colors ${
                                                log.isBillable ? 'erp-chip-success' : 'erp-chip-neutral'
                                            } ${log.status === 'LOCKED' ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer hover:opacity-80'}`}
                                            title={log.status === 'LOCKED' ? 'Locked entry' : 'Click to switch billing category'}
                                        >
                                            {log.isBillable ? 'Billable' : 'Non-billable'}
                                        </button>
                                    </td>
                                    <td>
                                        <span className={`erp-chip ${log.source === 'TIMER' ? 'erp-chip-accent' : 'erp-chip-warning'}`}>
                                            {log.source === 'TIMER' ? 'Live (auto)' : 'Manual'}
                                        </span>
                                    </td>
                                    <td className="text-right font-mono font-medium text-ink num whitespace-nowrap">
                                        {formatDuration(sec)}
                                    </td>
                                    <td className="max-w-[200px]">
                                        <span className="block truncate text-muted-ink" title={log.notes}>
                                            {log.notes || '—'}
                                        </span>
                                    </td>
                                    <td>{renderStatus(log.status)}</td>
                                    <td className="text-right whitespace-nowrap">
                                        {log.status !== 'APPROVED' && log.status !== 'LOCKED' ? (
                                            <div className="inline-flex items-center gap-1">
                                                <button
                                                    type="button"
                                                    onClick={() => handleStatus(log, 'APPROVED')}
                                                    className="p-1.5 rounded-input text-muted-ink hover:text-success hover:bg-paper-3 transition-colors"
                                                    title="Approve entry"
                                                >
                                                    <CheckCircle className="w-4 h-4" />
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => handleStatus(log, 'REJECTED')}
                                                    className="p-1.5 rounded-input text-muted-ink hover:text-error hover:bg-paper-3 transition-colors"
                                                    title="Reject entry"
                                                >
                                                    <XCircle className="w-4 h-4" />
                                                </button>
                                            </div>
                                        ) : (
                                            <span className="text-xs text-muted-ink">
                                                {log.approvedByName || '—'}
                                            </span>
                                        )}
                                    </td>
                                </tr>
                            );
                        })
                    ) : (
                        <tr>
                            <td colSpan={9} className="text-center py-12 text-muted-ink">
                                <Clock className="w-8 h-8 mx-auto mb-2 opacity-30" />
                                <p className="text-sm">No time logs found for this period.</p>
                            </td>
                        </tr>
                    )}
                </tbody>
            </table>
        </div>
    );
};

export default TimeLogsTab;
