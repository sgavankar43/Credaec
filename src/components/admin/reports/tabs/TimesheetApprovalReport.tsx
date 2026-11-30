import React, { useState } from 'react';
import { Check, X, Bell, Inbox } from 'lucide-react';
import { cn } from '../../../../lib/utils';
import { apiClient } from '../../../../services/apiClient';
import type { ReportDataset, EntryGroupStatus } from '../../../../services/reportData';
import { useToast } from '../../../../hooks/useToast';

interface TimesheetApprovalReportProps {
    dataset: ReportDataset;
    onDataChange: () => void;
}

type StatusFilter = 'all' | 'submitted' | 'rejected' | 'draft';

const STATUS_STYLES: Record<EntryGroupStatus, { label: string; className: string }> = {
    APPROVED: { label: 'Approved', className: 'bg-emerald-50 text-emerald-700' },
    LOCKED: { label: 'Locked', className: 'bg-slate-100 text-slate-600' },
    SUBMITTED: { label: 'Pending', className: 'bg-amber-50 text-amber-700' },
    REJECTED: { label: 'Rejected', className: 'bg-red-50 text-red-700' },
    DRAFT: { label: 'Draft', className: 'bg-slate-100 text-slate-500' },
    NO_ENTRIES: { label: 'No Entries', className: 'bg-slate-100 text-slate-400' },
};

const FILTER_BUTTONS: { id: StatusFilter; label: string }[] = [
    { id: 'all', label: 'All' },
    { id: 'submitted', label: 'Pending Only' },
    { id: 'rejected', label: 'Rejected Only' },
    { id: 'draft', label: 'Not Submitted' },
];

const TimesheetApprovalReport: React.FC<TimesheetApprovalReportProps> = ({ dataset, onDataChange }) => {
    const { success, info } = useToast();
    const [selectedIds, setSelectedIds] = useState<string[]>([]);
    const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');

    const rows = statusFilter === 'all'
        ? dataset.approvals
        : dataset.approvals.filter(a => a.status === (statusFilter.toUpperCase() as EntryGroupStatus));

    const actionableRows = rows.filter(r => r.openEntryIds.length > 0);
    const selectedActionable = selectedIds
        .map(id => dataset.approvals.find(a => a.employeeId === id))
        .filter((a): a is (typeof dataset.approvals)[number] => !!a && a.openEntryIds.length > 0);

    const toggleSelection = (id: string) => {
        setSelectedIds(prev => prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id]);
    };

    const toggleAll = () => {
        const selectableIds = actionableRows.map(r => r.employeeId);
        const allSelected = selectableIds.length > 0 && selectableIds.every(id => selectedIds.includes(id));
        setSelectedIds(allSelected ? [] : selectableIds);
    };

    const clearSelection = () => setSelectedIds([]);

    const handleBulk = async (status: 'APPROVED' | 'REJECTED') => {
        if (selectedActionable.length === 0) {
            info('Select rows with open entries first.');
            return;
        }
        let entryCount = 0;
        for (const row of selectedActionable) {
            for (const entryId of row.openEntryIds) {
                await apiClient.put(`/entries/${entryId}`, { status });
                entryCount++;
            }
        }
        clearSelection();
        onDataChange();
        success(`${status === 'APPROVED' ? 'Approved' : 'Rejected'} ${entryCount} ${entryCount === 1 ? 'entry' : 'entries'} from ${selectedActionable.length} ${selectedActionable.length === 1 ? 'employee' : 'employees'}.`);
    };

    const handleRemind = () => {
        info(`Reminder sent to ${selectedActionable.length} ${selectedActionable.length === 1 ? 'employee' : 'employees'}.`);
    };

    const selectableIds = actionableRows.map(r => r.employeeId);
    const allSelected = selectableIds.length > 0 && selectableIds.every(id => selectedIds.includes(id));

    return (
        <div className="space-y-6">
            {/* Approval Table */}
            <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
                <div className="p-6 border-b border-slate-100 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
                    <div className="flex items-center space-x-4">
                        <h3 className="text-lg font-semibold text-slate-800">Timesheet Status</h3>
                        <span className="text-xs text-slate-400">{dataset.rangeLabel}</span>
                        {selectedIds.length > 0 && (
                            <span className="text-sm font-medium text-blue-600 bg-blue-50 px-2 py-1 rounded-md">
                                {selectedIds.length} Selected
                            </span>
                        )}
                    </div>

                    {/* Bulk Actions / Filters */}
                    <div className="flex flex-wrap items-center space-x-2">
                        {selectedIds.length > 0 ? (
                            <>
                                <button
                                    onClick={() => handleBulk('APPROVED')}
                                    className="flex items-center px-3 py-1.5 bg-emerald-600 text-white rounded-lg text-xs font-medium hover:bg-emerald-700 transition-colors"
                                >
                                    <Check className="h-3 w-3 mr-1.5" /> Approve Selected
                                </button>
                                <button
                                    onClick={() => handleBulk('REJECTED')}
                                    className="flex items-center px-3 py-1.5 bg-red-600 text-white rounded-lg text-xs font-medium hover:bg-red-700 transition-colors"
                                >
                                    <X className="h-3 w-3 mr-1.5" /> Reject Selected
                                </button>
                                <button
                                    onClick={handleRemind}
                                    className="flex items-center px-3 py-1.5 bg-slate-100 text-slate-700 rounded-lg text-xs font-medium hover:bg-slate-200 transition-colors"
                                >
                                    <Bell className="h-3 w-3 mr-1.5" /> Remind
                                </button>
                                <button
                                    onClick={clearSelection}
                                    className="px-3 py-1.5 text-slate-500 hover:text-slate-700 text-xs font-medium"
                                >
                                    Clear
                                </button>
                            </>
                        ) : (
                            <div className="flex space-x-1 bg-slate-50 rounded-lg p-1">
                                {FILTER_BUTTONS.map(btn => (
                                    <button
                                        key={btn.id}
                                        onClick={() => setStatusFilter(btn.id)}
                                        className={cn("px-3 py-1 rounded text-xs font-medium transition-colors",
                                            statusFilter === btn.id
                                                ? "bg-white shadow-sm text-slate-800"
                                                : "text-slate-500 hover:text-slate-800")}
                                    >
                                        {btn.label}
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>
                </div>

                <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                        <thead className="bg-slate-50 text-slate-500 font-medium border-b border-slate-100">
                            <tr>
                                <th className="px-6 py-4 w-12 text-center">
                                    <input
                                        type="checkbox"
                                        className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                                        checked={allSelected}
                                        onChange={toggleAll}
                                        disabled={actionableRows.length === 0}
                                    />
                                </th>
                                <th className="px-6 py-4">Employee</th>
                                <th className="px-6 py-4">Period</th>
                                <th className="px-6 py-4">Submitted On</th>
                                <th className="px-6 py-4 text-center">Hours</th>
                                <th className="px-6 py-4 text-center">Entries</th>
                                <th className="px-6 py-4 text-center">Status</th>
                                <th className="px-6 py-4">Approved By</th>
                                <th className="px-6 py-4">Remarks</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {rows.map((row) => {
                                const status = STATUS_STYLES[row.status] || STATUS_STYLES.NO_ENTRIES;
                                const isSelectable = row.openEntryIds.length > 0;
                                return (
                                    <tr
                                        key={row.employeeId}
                                        className={cn("transition-colors",
                                            selectedIds.includes(row.employeeId) && "bg-blue-50/50",
                                            !selectedIds.includes(row.employeeId) && "hover:bg-slate-50")}
                                    >
                                        <td className="px-6 py-4 text-center">
                                            <input
                                                type="checkbox"
                                                className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 disabled:opacity-30"
                                                checked={selectedIds.includes(row.employeeId)}
                                                disabled={!isSelectable}
                                                onChange={() => toggleSelection(row.employeeId)}
                                            />
                                        </td>
                                        <td className="px-6 py-4">
                                            <div className="flex items-center">
                                                <div className="h-8 w-8 rounded-full bg-blue-100 text-blue-600 flex items-center justify-center mr-3 text-xs font-bold">
                                                    {row.initials}
                                                </div>
                                                <span className="font-medium text-slate-900">{row.employeeName}</span>
                                            </div>
                                        </td>
                                        <td className="px-6 py-4 text-slate-600">{row.rangeLabel}</td>
                                        <td className="px-6 py-4 text-slate-600">{row.submittedOn}</td>
                                        <td className="px-6 py-4 text-center font-mono text-slate-700">{row.hours > 0 ? `${row.hours}h` : '-'}</td>
                                        <td className="px-6 py-4 text-center text-slate-600">{row.entryCount}</td>
                                        <td className="px-6 py-4 text-center">
                                            <span className={cn("inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium", status.className)}>
                                                {status.label}
                                            </span>
                                        </td>
                                        <td className="px-6 py-4 text-slate-500">{row.approvedBy}</td>
                                        <td className="px-6 py-4 text-slate-500 italic max-w-xs truncate" title={row.remarks}>{row.remarks}</td>
                                    </tr>
                                );
                            })}
                            {rows.length === 0 && (
                                <tr>
                                    <td colSpan={9} className="px-6 py-12 text-center">
                                        <Inbox className="h-8 w-8 text-slate-300 mx-auto mb-2" />
                                        <p className="text-slate-500">No timesheets match the current filters for {dataset.rangeLabel}.</p>
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    );
};

export default TimesheetApprovalReport;
