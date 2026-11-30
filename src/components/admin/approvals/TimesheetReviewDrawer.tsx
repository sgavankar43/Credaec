import React, { useState } from 'react';
import { X, CheckCircle, XCircle, FileText, DollarSign, AlertTriangle } from 'lucide-react';
import { cn } from '../../../lib/utils';
import type { ApprovalRequest } from '../../../types/schema';
import { durationToSeconds, formatDuration } from '../../../lib/duration';

interface TimesheetReviewDrawerProps {
    isOpen: boolean;
    onClose: () => void;
    approval: ApprovalRequest | null;
    onApprove: (id: string) => void;
    onReject: (id: string) => void;
}

type TabId = 'summary' | 'details' | 'cost' | 'history';

const formatMoney = (amount: number) => `₹${Math.round(amount).toLocaleString('en-IN')}`;
const exactHours = (seconds?: number, fallbackHours?: number) =>
    (seconds != null ? seconds / 3600 : (fallbackHours || 0)).toFixed(2);

const TimesheetReviewDrawer: React.FC<TimesheetReviewDrawerProps> = ({
    isOpen,
    onClose,
    approval,
    onApprove,
    onReject
}) => {
    const [activeTab, setActiveTab] = useState<TabId>('summary');

    if (!isOpen || !approval) return null;

    const projectSeconds = new Map<string, number>();
    (approval.entries || []).forEach(entry => {
        projectSeconds.set(entry.projectName, (projectSeconds.get(entry.projectName) || 0) + durationToSeconds(entry));
    });

    return (
        <div className="fixed inset-0 z-50 flex justify-end">
            {/* Backdrop */}
            <div className="absolute inset-0 bg-black/20 backdrop-blur-sm transition-opacity" onClick={onClose} />

            {/* Drawer Panel */}
            <div className="relative w-full max-w-2xl bg-white h-full shadow-2xl flex flex-col animate-in slide-in-from-right duration-300">
                {/* Header */}
                <div className="px-6 py-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
                    <div>
                        <h2 className="text-lg font-bold text-slate-900">{approval.employeeName}</h2>
                        <div className="flex items-center text-sm text-slate-500 mt-1">
                            <span className="bg-slate-200 text-slate-600 px-2 py-0.5 rounded text-xs font-semibold mr-2">{approval.employeeId}</span>
                            <span>{approval.weekRange}</span>
                        </div>
                    </div>
                    <button onClick={onClose} className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-200 rounded-full transition-colors">
                        <X className="h-5 w-5" />
                    </button>
                </div>

                {/* Tabs */}
                <div className="flex border-b border-slate-200 px-6 space-x-6">
                    {(['summary', 'details', 'cost', 'history'] as TabId[]).map((tab) => (
                        <button
                            key={tab}
                            onClick={() => setActiveTab(tab)}
                            className={cn(
                                "py-3 text-sm font-medium border-b-2 transition-colors capitalize",
                                activeTab === tab ? "border-blue-600 text-blue-600" : "border-transparent text-slate-500 hover:text-slate-700"
                            )}
                        >
                            {tab === 'details' ? 'Detailed Entries' : tab === 'cost' ? 'Cost & Billing' : tab}
                        </button>
                    ))}
                </div>

                {/* Content Area */}
                <div className="flex-1 overflow-y-auto p-6 bg-white">
                    {activeTab === 'summary' && (
                        <div className="space-y-6">
                            <div className="grid grid-cols-2 gap-4">
                                <div className="p-4 bg-blue-50 rounded-xl border border-blue-100">
                                    <div className="text-sm text-blue-600 font-medium">Total Hours</div>
                                    <div className="text-2xl font-bold text-blue-900">{exactHours(approval.totalSeconds, approval.totalHours)}</div>
                                </div>
                                <div className="p-4 bg-emerald-50 rounded-xl border border-emerald-100">
                                    <div className="text-sm text-emerald-600 font-medium">Billable Hours</div>
                                    <div className="text-2xl font-bold text-emerald-900">{exactHours(approval.billableSeconds, approval.billableHours)}</div>
                                </div>
                            </div>

                            <div>
                                <h3 className="text-sm font-bold text-slate-900 mb-3">Project Distribution</h3>
                                <div className="space-y-3">
                                    {approval.projects.map((proj, idx) => (
                                        <div key={idx} className="flex items-center justify-between p-3 border border-slate-100 rounded-lg">
                                            <div className="flex items-center">
                                                <div className="w-2 h-8 bg-blue-500 rounded-full mr-3"></div>
                                                <span className="font-medium text-slate-700">{proj}</span>
                                            </div>
                                            <span className="text-slate-500 font-mono">
                                                {projectSeconds.has(proj) ? formatDuration(projectSeconds.get(proj) || 0) : '—'}
                                            </span>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        </div>
                    )}

                    {activeTab === 'details' && (
                        approval.entries && approval.entries.length > 0 ? (
                            <div className="space-y-3">
                                {approval.entries.map(entry => (
                                    <div key={entry.id} className="p-4 border border-slate-200 rounded-xl">
                                        <div className="flex items-start justify-between gap-3">
                                            <div className="min-w-0">
                                                <div className="flex items-center gap-2 flex-wrap">
                                                    <span className="font-medium text-slate-900">{entry.projectName}</span>
                                                    <span className="text-xs text-slate-400">{entry.date}</span>
                                                    <span className={cn(
                                                        "px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wide",
                                                        entry.status === 'APPROVED' || entry.status === 'LOCKED' ? "bg-emerald-100 text-emerald-700" :
                                                            entry.status === 'REJECTED' ? "bg-rose-100 text-rose-700" :
                                                                entry.status === 'SUBMITTED' ? "bg-blue-100 text-blue-700" : "bg-slate-100 text-slate-600"
                                                    )}>
                                                        {entry.status}
                                                    </span>
                                                </div>
                                                <div className="text-sm text-slate-500 mt-1">{entry.categoryName}</div>
                                                {entry.description && (
                                                    <div className="text-sm text-slate-600 mt-2">{entry.description}</div>
                                                )}
                                            </div>
                                            <div className="text-right shrink-0">
                                                <div className="font-mono font-semibold text-slate-900">{formatDuration(durationToSeconds(entry))}</div>
                                                <div className={cn("text-xs font-medium", entry.isBillable ? "text-emerald-600" : "text-slate-400")}>
                                                    {entry.isBillable ? 'Billable' : 'Non-billable'}
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        ) : (
                            <div className="text-center py-10 text-slate-500">
                                <FileText className="h-12 w-12 mx-auto text-slate-300 mb-3" />
                                <p>No detailed entries recorded for this week.</p>
                            </div>
                        )
                    )}

                    {activeTab === 'cost' && (
                        <div className="space-y-6">
                            <div className="p-4 bg-slate-50 rounded-xl border border-slate-200">
                                <h4 className="text-sm font-bold text-slate-700 mb-4 flex items-center">
                                    <DollarSign className="h-4 w-4 mr-2" /> Financial Impact
                                </h4>
                                <div className="space-y-3">
                                    <div className="flex justify-between text-sm">
                                        <span className="text-slate-500">Employee Cost Rate</span>
                                        <span className="font-mono text-slate-700">{formatMoney(approval.costRate || 0)} / hr</span>
                                    </div>
                                    <div className="flex justify-between text-sm">
                                        <span className="text-slate-500">Total Labor Cost</span>
                                        <span className="font-mono font-bold text-slate-900">
                                            {formatMoney(approval.totalCost ?? (approval.totalSeconds != null ? approval.totalSeconds / 3600 : approval.totalHours) * (approval.costRate || 0))}
                                        </span>
                                    </div>
                                    <div className="border-t border-slate-200 my-2"></div>
                                    <div className="flex justify-between text-sm">
                                        <span className="text-slate-500">Est. Billable Amount</span>
                                        <span className="font-mono font-bold text-emerald-600">{formatMoney(approval.billableValue || 0)}</span>
                                    </div>
                                </div>
                            </div>
                            <div className="p-3 bg-amber-50 rounded-lg text-xs text-amber-700 flex items-start">
                                <AlertTriangle className="h-4 w-4 mr-2 flex-shrink-0 mt-0.5" />
                                Cost rates come from the employee's payroll rate or profile cost rate. Billable value uses each project's configured rate.
                            </div>
                        </div>
                    )}

                    {activeTab === 'history' && (
                        <div className="space-y-4">
                            <div className="flex space-x-3">
                                <div className="flex-shrink-0 mt-1">
                                    <div className="h-2 w-2 rounded-full bg-blue-500 ring-4 ring-white"></div>
                                </div>
                                <div className="flex-1 pb-4 border-l border-slate-100 pl-4 ml-[-5px]">
                                    <p className="text-sm text-slate-900 font-medium">{approval.employeeName}</p>
                                    <p className="text-xs text-slate-500">Submitted timesheet for approval</p>
                                    <p className="text-xs text-slate-400 mt-1">{approval.submittedOn}</p>
                                </div>
                            </div>
                            {(approval.status === 'APPROVED' || approval.status === 'REJECTED') && (
                                <div className="flex space-x-3">
                                    <div className="flex-shrink-0 mt-1">
                                        <div className={cn("h-2 w-2 rounded-full ring-4 ring-white", approval.status === 'APPROVED' ? "bg-emerald-500" : "bg-rose-500")}></div>
                                    </div>
                                    <div className="flex-1 pb-4 border-l border-slate-100 pl-4 ml-[-5px]">
                                        <p className="text-sm text-slate-900 font-medium">{approval.approvedBy || 'Administrator'}</p>
                                        <p className="text-xs text-slate-500">
                                            {approval.status === 'APPROVED' ? 'Approved the timesheet' : 'Rejected the timesheet'}
                                        </p>
                                        {approval.lastUpdated && (
                                            <p className="text-xs text-slate-400 mt-1">
                                                {new Date(approval.lastUpdated).toLocaleString()}
                                            </p>
                                        )}
                                    </div>
                                </div>
                            )}
                        </div>
                    )}
                </div>

                {/* Footer Actions */}
                <div className="p-6 border-t border-slate-200 bg-slate-50 flex justify-end space-x-3">
                    <button
                        onClick={() => onReject(approval.id)}
                        className="px-4 py-2 border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 hover:text-rose-600 rounded-lg text-sm font-medium transition-colors flex items-center"
                    >
                        <XCircle className="h-4 w-4 mr-2" />
                        Reject
                    </button>
                    <button
                        onClick={() => onApprove(approval.id)}
                        className="px-6 py-2 bg-blue-600 text-white hover:bg-blue-700 rounded-lg text-sm font-medium transition-colors shadow-sm flex items-center"
                    >
                        <CheckCircle className="h-4 w-4 mr-2" />
                        Approve Timesheet
                    </button>
                </div>
            </div>
        </div>
    );
};

export default TimesheetReviewDrawer;
