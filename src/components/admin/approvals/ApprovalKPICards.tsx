import React from 'react';
import type { ApprovalRequest, ApprovalStatus } from '../../../types/schema';

interface ApprovalKPICardsProps {
    approvals: ApprovalRequest[];
    activeStatusFilter: ApprovalStatus | 'ALL';
    onStatusFilter: (status: ApprovalStatus | 'ALL') => void;
}

const ApprovalKPICards: React.FC<ApprovalKPICardsProps> = ({
    approvals,
    activeStatusFilter,
    onStatusFilter,
}) => {
    const submitted = approvals.filter((a) => a.status === 'SUBMITTED').length;
    const pending = approvals.filter((a) => a.status === 'PENDING').length;
    const rejected = approvals.filter((a) => a.status === 'REJECTED').length;
    const overdue = approvals.filter((a) => a.status === 'OVERDUE').length;
    const totalHours = approvals.reduce((s, a) => s + a.totalHours, 0);
    const billableHours = approvals.reduce((s, a) => s + a.billableHours, 0);

    const statusCells: Array<{
        key: ApprovalStatus;
        label: string;
        value: number;
        accentClass: string;
    }> = [
        { key: 'SUBMITTED', label: 'Submitted', value: submitted, accentClass: 'text-accent' },
        { key: 'PENDING', label: 'Pending', value: pending, accentClass: 'text-signal-ink' },
        { key: 'REJECTED', label: 'Rejected', value: rejected, accentClass: 'text-error' },
        { key: 'OVERDUE', label: 'Overdue', value: overdue, accentClass: 'text-error' },
    ];

    return (
        <div
            className="erp-ledger"
            style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))' }}
        >
            {statusCells.map((cell) => {
                const isActive = activeStatusFilter === cell.key;
                return (
                    <button
                        key={cell.key}
                        type="button"
                        onClick={() => onStatusFilter(isActive ? 'ALL' : cell.key)}
                        className={`erp-ledger-cell text-left transition-colors cursor-pointer ${
                            isActive ? 'bg-accent-soft' : 'hover:bg-paper-2'
                        }`}
                    >
                        <span className="erp-ledger-label">{cell.label}</span>
                        <span className={`erp-ledger-value num ${cell.accentClass}`}>{cell.value}</span>
                        <span className="erp-ledger-meta">
                            {isActive ? 'Filter active (click to clear)' : 'Click to filter'}
                        </span>
                    </button>
                );
            })}

            <div className="erp-ledger-cell">
                <span className="erp-ledger-label">Total hours</span>
                <span className="erp-ledger-value num">{totalHours.toFixed(2)} h</span>
                <span className="erp-ledger-meta">Across {approvals.length} requests</span>
            </div>

            <div className="erp-ledger-cell">
                <span className="erp-ledger-label">Billable hours</span>
                <span className="erp-ledger-value num text-success">{billableHours.toFixed(2)} h</span>
                <span className="erp-ledger-meta">
                    {totalHours > 0 ? `${((billableHours / totalHours) * 100).toFixed(1)}% of total` : 'No hours yet'}
                </span>
            </div>
        </div>
    );
};

export default ApprovalKPICards;
