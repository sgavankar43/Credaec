import React, { useMemo } from 'react';
import { ArrowLeft, CheckCircle, Download, Printer } from 'lucide-react';
import { format, isWithinInterval, parseISO } from 'date-fns';
import { resolveDateRange } from '../../../utils/dateRange';
import { formatDuration } from '../../../lib/duration';
import { pmsService } from '../../../services/pmsService';
import { useToast } from '../../../hooks/useToast';
import type { TimeLog, User } from '../../../types/schema';

interface TimesheetDetailViewProps {
    employeeId: string;
    employees: User[];
    logs: TimeLog[];
    dateRange: string;
    onBack: () => void;
    onRefresh: () => void;
}

const TimesheetDetailView: React.FC<TimesheetDetailViewProps> = ({
    employeeId,
    employees,
    logs,
    dateRange,
    onBack,
    onRefresh,
}) => {
    const { success, info, error } = useToast();
    const employee = employees.find((u) => u.id === employeeId);
    const range = dateRange === 'all' ? null : resolveDateRange(dateRange);

    const entries = useMemo(() => {
        return logs
            .filter((e) => e.employeeId === employeeId)
            .filter((e) => {
                if (!range || !e.loggedDate) return true;
                return isWithinInterval(parseISO(e.loggedDate), { start: range.start, end: range.end });
            })
            .sort((a, b) => a.loggedDate.localeCompare(b.loggedDate));
    }, [logs, employeeId, range]);

    const toSeconds = (e: TimeLog) =>
        e.durationMs && e.durationMs > 0 ? Math.round(e.durationMs / 1000) : Math.round(Number(e.hoursLogged || 0) * 3600);

    const totalSeconds = entries.reduce((s, e) => s + toSeconds(e), 0);
    const billableSeconds = entries.filter((e) => e.isBillable).reduce((s, e) => s + toSeconds(e), 0);
    const nonBillableSeconds = totalSeconds - billableSeconds;
    const openEntries = entries.filter((e) => e.status !== 'APPROVED' && e.status !== 'LOCKED');

    const dailyGroups = useMemo(() => {
        const map = new Map<string, TimeLog[]>();
        entries.forEach((e) => {
            const list = map.get(e.loggedDate) || [];
            list.push(e);
            map.set(e.loggedDate, list);
        });
        return Array.from(map.entries()).map(([date, list]) => ({
            date,
            totalSeconds: list.reduce((s, e) => s + toSeconds(e), 0),
            entries: list,
        }));
    }, [entries]);

    const handleApproveAll = async () => {
        if (openEntries.length === 0) {
            info('No open entries to approve.');
            return;
        }
        try {
            await pmsService.bulkUpdateTimeLogStatus(
                openEntries.map((e) => e.id),
                'APPROVED'
            );
            success(`Approved ${openEntries.length} entr${openEntries.length === 1 ? 'y' : 'ies'}.`);
            onRefresh();
        } catch {
            error('Failed to approve entries.');
        }
    };

    const handleExport = () => {
        const header = ['Date', 'Employee', 'Project', 'Work Stream', 'Billing Category', 'Source', 'Hours', 'Status', 'Notes'];
        const rows = entries.map((e) => [
            e.loggedDate,
            employee?.name || employeeId,
            e.projectTitle || 'Other',
            e.workType,
            e.workCategory,
            e.source,
            e.hoursLogged.toFixed(2),
            e.status,
            e.notes || '',
        ]);
        const csv = [header, ...rows]
            .map((r) => r.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
            .join('\n');
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `timesheet-${(employee?.name || employeeId).replace(/\s+/g, '_')}.csv`;
        link.click();
        URL.revokeObjectURL(url);
    };

    return (
        <div className="erp-panel overflow-hidden">
            <div className="px-6 py-4 border-b border-rule flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                    <button
                        type="button"
                        onClick={onBack}
                        className="p-1.5 rounded-input text-muted-ink hover:text-ink hover:bg-paper-2 transition-colors"
                        title="Back to summary"
                    >
                        <ArrowLeft className="w-4 h-4" />
                    </button>
                    <div className="h-9 w-9 rounded-input bg-rail text-rail-ink flex items-center justify-center text-xs font-semibold">
                        {employee?.avatarInitials || '??'}
                    </div>
                    <div>
                        <h2 className="text-base font-semibold text-ink">{employee?.name || 'Employee'}</h2>
                        <p className="text-xs text-muted-ink">
                            {employee?.department ? `${employee.department} · ` : ''}
                            {range ? range.label : 'All dates'}
                        </p>
                    </div>
                </div>

                <div className="flex items-center gap-2">
                    <button
                        type="button"
                        onClick={handleApproveAll}
                        disabled={openEntries.length === 0}
                        className="erp-btn erp-btn-primary"
                    >
                        <CheckCircle className="w-4 h-4" />
                        Approve open ({openEntries.length})
                    </button>
                    <button type="button" onClick={() => window.print()} disabled={entries.length === 0} className="erp-btn erp-btn-secondary">
                        <Printer className="w-4 h-4" />
                        Print
                    </button>
                    <button type="button" onClick={handleExport} disabled={entries.length === 0} className="erp-btn erp-btn-secondary">
                        <Download className="w-4 h-4" />
                        Export
                    </button>
                </div>
            </div>

            <div className="grid grid-cols-3 bg-rule gap-px border-b border-rule">
                <div className="bg-paper-2 px-5 py-3.5 text-center">
                    <div className="text-xs font-medium text-muted-ink">Total hours</div>
                    <div className="text-lg font-semibold font-mono text-ink num mt-0.5">{formatDuration(totalSeconds)}</div>
                </div>
                <div className="bg-paper-2 px-5 py-3.5 text-center">
                    <div className="text-xs font-medium text-muted-ink">Billable</div>
                    <div className="text-lg font-semibold font-mono text-success num mt-0.5">{formatDuration(billableSeconds)}</div>
                </div>
                <div className="bg-paper-2 px-5 py-3.5 text-center">
                    <div className="text-xs font-medium text-muted-ink">Non-billable</div>
                    <div className="text-lg font-semibold font-mono text-ink-2 num mt-0.5">{formatDuration(nonBillableSeconds)}</div>
                </div>
            </div>

            <div className="p-6 space-y-4">
                {dailyGroups.length > 0 ? (
                    dailyGroups.map((day) => (
                        <div key={day.date} className="border border-rule rounded-card overflow-hidden">
                            <div className="px-4 py-2 bg-paper-2 border-b border-rule flex items-center justify-between text-sm">
                                <span className="font-medium text-ink">
                                    {format(parseISO(day.date), 'EEEE, MMM d, yyyy')}
                                </span>
                                <span className="font-mono font-semibold text-ink num">{formatDuration(day.totalSeconds)}</span>
                            </div>
                            <div className="divide-y divide-rule">
                                {day.entries.map((entry) => (
                                    <div key={entry.id} className="px-4 py-3 flex items-start justify-between gap-4 text-sm">
                                        <div className="min-w-0">
                                            <div className="flex flex-wrap items-center gap-2">
                                                <span className="font-medium text-ink">
                                                    {entry.projectCode ? `${entry.projectCode}: ` : ''}
                                                    {entry.projectTitle || 'Other'}
                                                </span>
                                                {entry.taskCategoryName && (
                                                    <span className="erp-chip erp-chip-neutral">
                                                        {entry.taskCategoryName}
                                                    </span>
                                                )}
                                                <span className={`erp-chip ${entry.isBillable ? 'erp-chip-success' : 'erp-chip-neutral'}`}>
                                                    {entry.isBillable ? 'Billable' : 'Non-billable'}
                                                </span>
                                                <span className={`erp-chip ${entry.source === 'TIMER' ? 'erp-chip-accent' : 'erp-chip-warning'}`}>
                                                    {entry.source === 'TIMER' ? 'Live (auto)' : 'Manual'}
                                                </span>
                                                <span
                                                    className={`erp-chip ${
                                                        entry.status === 'APPROVED'
                                                            ? 'erp-chip-success'
                                                            : entry.status === 'SUBMITTED'
                                                              ? 'erp-chip-warning'
                                                              : entry.status === 'REJECTED'
                                                                ? 'erp-chip-error'
                                                                : 'erp-chip-neutral'
                                                    }`}
                                                >
                                                    {entry.status}
                                                </span>
                                            </div>
                                            {entry.notes && (
                                                <p className="text-xs text-muted-ink mt-1.5">{entry.notes}</p>
                                            )}
                                        </div>
                                        <div className="font-mono font-medium text-ink num shrink-0">
                                            {formatDuration(toSeconds(entry))}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    ))
                ) : (
                    <div className="py-10 text-center text-sm text-muted-ink">
                        No time entries recorded for this period.
                    </div>
                )}
            </div>
        </div>
    );
};

export default TimesheetDetailView;
