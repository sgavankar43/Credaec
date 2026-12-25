import React, { useState } from 'react';
import { CheckCircle, FileText, X, XCircle } from 'lucide-react';
import { formatDuration } from '../../../lib/duration';
import type { ApprovalEntry, ApprovalRequest } from '../../../types/schema';

interface TimesheetReviewDrawerProps {
    isOpen: boolean;
    onClose: () => void;
    approval: ApprovalRequest | null;
    onApprove: (id: string, entryIds?: string[]) => void;
    onReject: (id: string, rejectedReason?: string, entryIds?: string[]) => void;
}

type TabId = 'summary' | 'details' | 'cost' | 'history';

const TimesheetReviewDrawer: React.FC<TimesheetReviewDrawerProps> = ({
    isOpen,
    onClose,
    approval,
    onApprove,
    onReject,
}) => {
    const [activeTab, setActiveTab] = useState<TabId>('summary');
    const [reason, setReason] = useState('');

    if (!isOpen || !approval) return null;

    const projectTotals = new Map<string, number>();
    (approval.entries || []).forEach((e) => {
        projectTotals.set(e.projectName, (projectTotals.get(e.projectName) || 0) + e.durationSeconds);
    });

    const formatMoney = (value: number) =>
        new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 2 }).format(value);

    const renderEntryStatus = (entry: ApprovalEntry) => {
        switch (entry.status) {
            case 'APPROVED':
            case 'LOCKED':
                return <span className="erp-chip erp-chip-success">{entry.status}</span>;
            case 'REJECTED':
                return <span className="erp-chip erp-chip-error">Rejected</span>;
            case 'SUBMITTED':
                return <span className="erp-chip erp-chip-warning">Pending</span>;
            default:
                return <span className="erp-chip erp-chip-neutral">{entry.status}</span>;
        }
    };

    return (
        <div className="fixed inset-0 z-[var(--z-modal)] flex justify-end">
            <div className="absolute inset-0 bg-[var(--color-backdrop)]" onClick={onClose} />

            <div className="relative z-10 w-full max-w-2xl bg-paper border-l border-rule h-full flex flex-col">
                <div className="px-6 py-4 border-b border-rule bg-paper-2 flex items-center justify-between gap-4">
                    <div className="min-w-0">
                        <h2 className="text-base font-semibold text-ink truncate">{approval.employeeName}</h2>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-ink mt-1">
                            {approval.employeeCode && (
                                <span className="font-mono bg-paper border border-rule px-1.5 py-0.5 rounded-input text-ink-2">
                                    {approval.employeeCode}
                                </span>
                            )}
                            <span>{approval.weekRange}</span>
                            <span className="erp-chip erp-chip-neutral">
                                {approval.manualEntriesCount} manual entr{approval.manualEntriesCount === 1 ? 'y' : 'ies'}
                            </span>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label="Close drawer"
                        className="p-1.5 rounded-input text-muted-ink hover:text-ink hover:bg-paper-3 transition-colors"
                    >
                        <X className="w-4 h-4" />
                    </button>
                </div>

                <div className="flex border-b border-rule px-6 gap-6">
                    {(
                        [
                            { id: 'summary', label: 'Summary' },
                            { id: 'details', label: 'Detailed entries' },
                            { id: 'cost', label: 'Cost & billing' },
                            { id: 'history', label: 'History' },
                        ] as const
                    ).map((tab) => (
                        <button
                            key={tab.id}
                            type="button"
                            onClick={() => setActiveTab(tab.id)}
                            className={`py-3 text-sm font-medium border-b-2 transition-colors ${
                                activeTab === tab.id
                                    ? 'border-accent text-accent'
                                    : 'border-transparent text-muted-ink hover:text-ink'
                            }`}
                        >
                            {tab.label}
                        </button>
                    ))}
                </div>

                <div className="flex-1 overflow-y-auto p-6 space-y-6">
                    {activeTab === 'summary' && (
                        <>
                            <div className="grid grid-cols-3 bg-rule gap-px border border-rule rounded-card overflow-hidden">
                                <div className="bg-paper p-4">
                                    <div className="text-xs font-medium text-muted-ink">Total hours</div>
                                    <div className="text-xl font-semibold font-mono text-ink num mt-1">
                                        {approval.totalHours.toFixed(2)} h
                                    </div>
                                </div>
                                <div className="bg-paper p-4">
                                    <div className="text-xs font-medium text-muted-ink">Billable</div>
                                    <div className="text-xl font-semibold font-mono text-success num mt-1">
                                        {approval.billableHours.toFixed(2)} h
                                    </div>
                                </div>
                                <div className="bg-paper p-4">
                                    <div className="text-xs font-medium text-muted-ink">Non-billable</div>
                                    <div className="text-xl font-semibold font-mono text-ink-2 num mt-1">
                                        {approval.nonBillableHours.toFixed(2)} h
                                    </div>
                                </div>
                            </div>

                            <div>
                                <h3 className="text-sm font-semibold text-ink mb-3">Project distribution</h3>
                                <div className="divide-y divide-rule border border-rule rounded-card overflow-hidden">
                                    {Array.from(projectTotals.entries()).map(([projName, secs]) => (
                                        <div key={projName} className="px-4 py-3 flex items-center justify-between text-sm bg-paper">
                                            <span className="font-medium text-ink">{projName}</span>
                                            <span className="font-mono text-ink-2 num">{formatDuration(Math.round(secs))}</span>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        </>
                    )}

                    {activeTab === 'details' && (
                        approval.entries.length > 0 ? (
                            <div className="space-y-3">
                                {approval.entries.map((entry) => (
                                    <div key={entry.id} className="p-4 border border-rule rounded-card bg-paper space-y-2">
                                        <div className="flex items-start justify-between gap-3">
                                            <div className="min-w-0">
                                                <div className="flex flex-wrap items-center gap-2">
                                                    <span className="font-medium text-ink">
                                                        {entry.projectCode ? `${entry.projectCode}: ` : ''}
                                                        {entry.projectName}
                                                    </span>
                                                    <span className="text-xs text-muted-ink">{entry.date}</span>
                                                    <span className={`erp-chip ${entry.isBillable ? 'erp-chip-success' : 'erp-chip-neutral'}`}>
                                                        {entry.isBillable ? 'Billable' : 'Non-billable'}
                                                    </span>
                                                    {renderEntryStatus(entry)}
                                                </div>
                                                <div className="text-xs text-muted-ink mt-1">
                                                    {entry.taskCategoryName ? `${entry.taskCategoryName} · ` : ''}
                                                    {entry.workType === 'CHANGE_REQUEST'
                                                        ? `Change request${entry.changeRequestTitle ? `: ${entry.changeRequestTitle}` : ''}`
                                                        : entry.workType === 'OTHER'
                                                          ? 'Other'
                                                          : 'Baseline scope'}
                                                    {entry.clientName ? ` · ${entry.clientName}` : ''}
                                                </div>
                                                {entry.notes && (
                                                    <p className="text-sm text-ink-2 mt-2">{entry.notes}</p>
                                                )}
                                                {entry.rejectedReason && (
                                                    <p className="text-xs text-error mt-1">
                                                        Rejection note: {entry.rejectedReason}
                                                    </p>
                                                )}
                                            </div>
                                            <div className="text-right shrink-0 space-y-1.5">
                                                <div className="font-mono font-semibold text-ink num">
                                                    {formatDuration(Math.round(entry.durationSeconds))}
                                                </div>
                                                {entry.status === 'SUBMITTED' && (
                                                    <div className="inline-flex items-center gap-1">
                                                        <button
                                                            type="button"
                                                            onClick={() => onApprove(approval.id, [entry.id])}
                                                            className="p-1 rounded-input text-muted-ink hover:text-success hover:bg-paper-2 transition-colors"
                                                            title="Approve this entry"
                                                        >
                                                            <CheckCircle className="w-4 h-4" />
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => onReject(approval.id, reason || undefined, [entry.id])}
                                                            className="p-1 rounded-input text-muted-ink hover:text-error hover:bg-paper-2 transition-colors"
                                                            title="Reject this entry"
                                                        >
                                                            <XCircle className="w-4 h-4" />
                                                        </button>
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        ) : (
                            <div className="py-10 text-center text-muted-ink">
                                <FileText className="w-8 h-8 mx-auto mb-2 opacity-30" />
                                <p className="text-sm">No entries attached to this request.</p>
                            </div>
                        )
                    )}

                    {activeTab === 'cost' && (
                        <div className="space-y-4">
                            <div className="border border-rule rounded-card bg-paper-2 p-4 space-y-3 text-sm">
                                <div className="flex justify-between">
                                    <span className="text-muted-ink">Derived employee cost rate</span>
                                    <span className="font-mono text-ink num">{formatMoney(approval.costRate)} / hr</span>
                                </div>
                                <div className="flex justify-between">
                                    <span className="text-muted-ink">Estimated labor cost</span>
                                    <span className="font-mono font-semibold text-ink num">{formatMoney(approval.totalCost)}</span>
                                </div>
                                <div className="border-t border-rule pt-3 flex justify-between">
                                    <span className="text-muted-ink">Estimated billable value</span>
                                    <span className="font-mono font-semibold text-success num">{formatMoney(approval.billableValue)}</span>
                                </div>
                            </div>
                            <p className="text-xs text-muted-ink">
                                Billable value is calculated from each project&apos;s hourly client rate applied to billable hours only. Non-billable hours contribute to cost but not client billing.
                            </p>
                        </div>
                    )}

                    {activeTab === 'history' && (
                        <div className="space-y-4 text-sm">
                            <div className="border-l-2 border-accent pl-4 py-1">
                                <div className="font-medium text-ink">{approval.employeeName}</div>
                                <div className="text-xs text-muted-ink">Submitted entries for admin verification</div>
                                <div className="text-xs text-muted-ink mt-0.5">{approval.submittedOn}</div>
                            </div>
                            {(approval.status === 'APPROVED' || approval.status === 'REJECTED') && (
                                <div className={`border-l-2 pl-4 py-1 ${approval.status === 'APPROVED' ? 'border-success' : 'border-error'}`}>
                                    <div className="font-medium text-ink">{approval.approvedBy || 'Administrator'}</div>
                                    <div className="text-xs text-muted-ink">
                                        {approval.status === 'APPROVED'
                                            ? 'Approved and added to employee records'
                                            : 'Rejected entries'}
                                    </div>
                                    {approval.approvedAt && (
                                        <div className="text-xs text-muted-ink mt-0.5">
                                            {new Date(approval.approvedAt).toLocaleString()}
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>
                    )}
                </div>

                <div className="p-5 border-t border-rule bg-paper-2 space-y-3">
                    {approval.status !== 'APPROVED' && (
                        <div>
                            <label htmlFor="ap-reject-reason" className="block text-xs font-medium text-muted-ink mb-1">
                                Rejection note (optional)
                            </label>
                            <input
                                id="ap-reject-reason"
                                type="text"
                                value={reason}
                                onChange={(e) => setReason(e.target.value)}
                                placeholder="Reason if rejecting these manual entries…"
                                className="erp-input"
                            />
                        </div>
                    )}
                    <div className="flex justify-end gap-2">
                        <button
                            type="button"
                            onClick={() => {
                                onReject(approval.id, reason || undefined);
                                setReason('');
                            }}
                            className="erp-btn erp-btn-danger"
                        >
                            <XCircle className="w-4 h-4" />
                            Reject
                        </button>
                        <button
                            type="button"
                            onClick={() => {
                                onApprove(approval.id);
                                setReason('');
                            }}
                            className="erp-btn erp-btn-primary"
                        >
                            <CheckCircle className="w-4 h-4" />
                            Verify &amp; approve
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default TimesheetReviewDrawer;
