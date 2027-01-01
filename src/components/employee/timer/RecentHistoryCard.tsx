import React from 'react';
import { formatDuration } from '../../../lib/duration';
import type { TimeLogStatus, WorkType } from '../../../types/schema';

interface RecentHistoryEntry {
    id: string;
    projectTitle: string;
    workType: WorkType;
    taskCategoryName?: string | null;
    changeTitle?: string | null;
    durationSeconds: number;
    source?: 'MANUAL' | 'TIMER';
    status?: TimeLogStatus;
}

interface RecentHistoryCardProps {
    entries: RecentHistoryEntry[];
}

function statusBadge(entry: RecentHistoryEntry) {
    if (entry.status === 'LOCKED') {
        return <span className="erp-chip erp-chip-neutral">Locked</span>;
    }
    if (entry.source === 'TIMER') {
        return <span className="erp-chip erp-chip-success">Live · Auto</span>;
    }
    if (entry.status === 'APPROVED') {
        return <span className="erp-chip erp-chip-success">Manual · Approved</span>;
    }
    if (entry.status === 'REJECTED') {
        return <span className="erp-chip erp-chip-error">Manual · Rejected</span>;
    }
    return <span className="erp-chip erp-chip-warning">Manual · Pending</span>;
}

const RecentHistoryCard: React.FC<RecentHistoryCardProps> = ({ entries }) => {
    return (
        <div className="bg-paper rounded-card border border-rule overflow-hidden mb-6">
            <div className="px-6 py-4 border-b border-rule flex items-center justify-between">
                <h3 className="font-semibold text-ink">Today&apos;s Saved Sessions</h3>
            </div>
            <div className="divide-y divide-rule">
                {entries.length === 0 && (
                    <div className="p-6 text-sm text-muted-ink text-center">No entries logged today yet.</div>
                )}
                {entries.map(entry => (
                    <div
                        key={entry.id}
                        className="p-4 hover:bg-paper-2 transition-colors flex items-center justify-between gap-3"
                    >
                        <div className="min-w-0 pr-2 space-y-1">
                            <div className="font-medium text-sm text-ink truncate">{entry.projectTitle}</div>
                            <div className="text-xs text-muted-ink">
                                {entry.taskCategoryName ? `${entry.taskCategoryName} · ` : ''}
                                {entry.workType}
                                {entry.changeTitle ? ` | ${entry.changeTitle}` : ''}
                            </div>
                            <div>{statusBadge(entry)}</div>
                        </div>
                        <div className="text-right flex-shrink-0">
                            <div className="font-mono text-sm font-medium text-ink-2 tabular-nums">
                                {formatDuration(entry.durationSeconds)}
                            </div>
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );
};

export default RecentHistoryCard;
