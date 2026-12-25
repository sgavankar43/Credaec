import React from 'react';
import { AlertCircle, CheckCircle, Clock, Eye, XCircle } from 'lucide-react';
import type { ApprovalRequest, ApprovalStatus } from '../../../types/schema';

interface ApprovalTableProps {
    data: ApprovalRequest[];
    selectedIds: string[];
    onSelectionChange: (ids: string[]) => void;
    onView: (item: ApprovalRequest) => void;
    onApprove: (id: string) => void;
    onReject: (id: string) => void;
}

const ApprovalTable: React.FC<ApprovalTableProps> = ({
    data,
    selectedIds,
    onSelectionChange,
    onView,
    onApprove,
    onReject,
}) => {
    const toggleAll = (checked: boolean) => {
        onSelectionChange(checked ? data.map((d) => d.id) : []);
    };

    const toggleOne = (id: string) => {
        if (selectedIds.includes(id)) {
            onSelectionChange(selectedIds.filter((sid) => sid !== id));
        } else {
            onSelectionChange([...selectedIds, id]);
        }
    };

    const renderStatus = (status: ApprovalStatus) => {
        switch (status) {
            case 'SUBMITTED':
                return <span className="erp-chip erp-chip-accent">Submitted</span>;
            case 'PENDING':
                return (
                    <span className="erp-chip erp-chip-warning">
                        <Clock className="w-3 h-3" />
                        Pending
                    </span>
                );
            case 'APPROVED':
                return (
                    <span className="erp-chip erp-chip-success">
                        <CheckCircle className="w-3 h-3" />
                        Approved
                    </span>
                );
            case 'REJECTED':
                return (
                    <span className="erp-chip erp-chip-error">
                        <XCircle className="w-3 h-3" />
                        Rejected
                    </span>
                );
            case 'OVERDUE':
                return (
                    <span className="erp-chip erp-chip-error">
                        <AlertCircle className="w-3 h-3" />
                        Overdue
                    </span>
                );
        }
    };

    return (
        <div className="erp-panel overflow-hidden">
            <div className="overflow-x-auto">
                <table className="erp-table">
                    <thead>
                        <tr>
                            <th className="w-10 text-center">
                                <input
                                    type="checkbox"
                                    aria-label="Select all approval requests"
                                    checked={data.length > 0 && selectedIds.length === data.length}
                                    onChange={(e) => toggleAll(e.target.checked)}
                                    className="rounded border-rule-2 text-accent focus:ring-focus"
                                />
                            </th>
                            <th>Employee</th>
                            <th>Week range</th>
                            <th className="text-right">Total hrs</th>
                            <th className="text-right">Billable</th>
                            <th className="text-right">Non-billable</th>
                            <th>Manual entries</th>
                            <th>Projects</th>
                            <th>Submitted on</th>
                            <th>Status</th>
                            <th className="text-right">Actions</th>
                        </tr>
                    </thead>
                    <tbody>
                        {data.length > 0 ? (
                            data.map((item) => (
                                <tr
                                    key={item.id}
                                    className={selectedIds.includes(item.id) ? 'bg-accent-soft/40' : ''}
                                >
                                    <td className="text-center">
                                        <input
                                            type="checkbox"
                                            aria-label={`Select ${item.employeeName}`}
                                            checked={selectedIds.includes(item.id)}
                                            onChange={() => toggleOne(item.id)}
                                            className="rounded border-rule-2 text-accent focus:ring-focus"
                                        />
                                    </td>
                                    <td>
                                        <div className="flex items-center gap-2.5">
                                            <div className="h-8 w-8 rounded-input bg-paper-3 border border-rule flex items-center justify-center text-xs font-semibold text-ink shrink-0">
                                                {item.avatarInitials}
                                            </div>
                                            <div className="min-w-0">
                                                <div className="font-medium text-ink truncate">{item.employeeName}</div>
                                                <div className="text-xs text-muted-ink font-mono">
                                                    {item.employeeCode || item.department || '—'}
                                                </div>
                                            </div>
                                        </div>
                                    </td>
                                    <td className="whitespace-nowrap text-ink-2">{item.weekRange}</td>
                                    <td className="text-right font-mono font-medium text-ink num">
                                        {item.totalHours.toFixed(2)}
                                    </td>
                                    <td className="text-right font-mono text-success num">
                                        {item.billableHours.toFixed(2)}
                                    </td>
                                    <td className="text-right font-mono text-muted-ink num">
                                        {item.nonBillableHours.toFixed(2)}
                                    </td>
                                    <td className="num">
                                        <span className="text-xs text-ink-2">
                                            {item.manualEntriesCount} total
                                        </span>
                                        {item.pendingManualCount > 0 && (
                                            <span className="ml-1.5 erp-chip erp-chip-warning">
                                                {item.pendingManualCount} pending
                                            </span>
                                        )}
                                    </td>
                                    <td>
                                        <span
                                            className="block truncate max-w-[160px] text-ink-2"
                                            title={item.projects.join(', ')}
                                        >
                                            {item.projects[0] || '—'}
                                            {item.projects.length > 1 && (
                                                <span className="text-xs text-muted-ink ml-1">
                                                    +{item.projects.length - 1}
                                                </span>
                                            )}
                                        </span>
                                    </td>
                                    <td className="whitespace-nowrap text-muted-ink text-xs">{item.submittedOn}</td>
                                    <td>{renderStatus(item.status)}</td>
                                    <td className="text-right whitespace-nowrap">
                                        <div className="inline-flex items-center gap-1">
                                            <button
                                                type="button"
                                                onClick={() => onView(item)}
                                                className="p-1.5 rounded-input text-muted-ink hover:text-accent hover:bg-paper-3 transition-colors"
                                                title="Review details"
                                            >
                                                <Eye className="w-4 h-4" />
                                            </button>
                                            {item.status !== 'APPROVED' && item.status !== 'REJECTED' && (
                                                <>
                                                    <button
                                                        type="button"
                                                        onClick={() => onApprove(item.id)}
                                                        className="p-1.5 rounded-input text-muted-ink hover:text-success hover:bg-paper-3 transition-colors"
                                                        title="Approve and add to records"
                                                    >
                                                        <CheckCircle className="w-4 h-4" />
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => onReject(item.id)}
                                                        className="p-1.5 rounded-input text-muted-ink hover:text-error hover:bg-paper-3 transition-colors"
                                                        title="Reject entries"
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
                                <td colSpan={11} className="text-center py-12 text-muted-ink">
                                    <CheckCircle className="w-8 h-8 mx-auto mb-2 opacity-30" />
                                    <p className="text-sm font-medium text-ink">No approval requests found</p>
                                    <p className="text-xs mt-1">
                                        Employee manual time entries submitted for verification will appear here.
                                    </p>
                                </td>
                            </tr>
                        )}
                    </tbody>
                </table>
            </div>
            <div className="px-4 py-3 bg-paper-2 border-t border-rule text-xs text-muted-ink">
                Showing <span className="font-medium text-ink num">{data.length}</span> approval request
                {data.length === 1 ? '' : 's'}
            </div>
        </div>
    );
};

export default ApprovalTable;
