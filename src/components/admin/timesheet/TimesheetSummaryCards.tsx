import React, { useMemo } from 'react';
import { isWithinInterval, parseISO } from 'date-fns';
import { resolveDateRange } from '../../../utils/dateRange';
import type { TimeLog } from '../../../types/schema';

interface TimesheetSummaryCardsProps {
    logs: TimeLog[];
    dateRange: string;
}

function logHours(entry: TimeLog): number {
    if (entry.durationMs && entry.durationMs > 0) return entry.durationMs / 3600000;
    return Number(entry.hoursLogged || 0);
}

const TimesheetSummaryCards: React.FC<TimesheetSummaryCardsProps> = ({ logs, dateRange }) => {
    const stats = useMemo(() => {
        const useAll = dateRange === 'all';
        const current = resolveDateRange(dateRange === 'all' ? 'this_week' : dateRange);
        const previous = resolveDateRange(dateRange === 'all' ? 'this_week' : dateRange, 1);

        let totalHrs = 0;
        let billableHrs = 0;
        let nonBillableHrs = 0;
        let prevTotalHrs = 0;
        let pendingCount = 0;

        for (const entry of logs) {
            const hrs = logHours(entry);
            const dateObj = entry.loggedDate ? parseISO(entry.loggedDate) : null;
            const inCurrent = useAll || (dateObj ? isWithinInterval(dateObj, { start: current.start, end: current.end }) : false);

            if (inCurrent) {
                totalHrs += hrs;
                if (entry.isBillable) billableHrs += hrs;
                else nonBillableHrs += hrs;
                if (entry.status === 'SUBMITTED') pendingCount += 1;
            }
            if (!useAll && dateObj && isWithinInterval(dateObj, { start: previous.start, end: previous.end })) {
                prevTotalHrs += hrs;
            }
        }

        const billablePct = totalHrs > 0 ? (billableHrs / totalHrs) * 100 : 0;
        const trendPct = prevTotalHrs > 0 ? ((totalHrs - prevTotalHrs) / prevTotalHrs) * 100 : 0;

        return {
            totalHrs,
            billableHrs,
            nonBillableHrs,
            billablePct,
            trendPct,
            trendLabel: useAll ? 'all recorded time' : `vs ${current.trendLabel}`,
            pendingCount,
            showTrend: !useAll && prevTotalHrs > 0,
        };
    }, [logs, dateRange]);

    return (
        <div
            className="erp-ledger"
            style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))' }}
        >
            <div className="erp-ledger-cell">
                <span className="erp-ledger-label">Total hours</span>
                <span className="erp-ledger-value num">{stats.totalHrs.toFixed(2)} h</span>
                <span className={`erp-ledger-meta ${stats.showTrend ? (stats.trendPct >= 0 ? 'text-success' : 'text-error') : ''}`}>
                    {stats.showTrend
                        ? `${stats.trendPct >= 0 ? '+' : ''}${stats.trendPct.toFixed(0)}% ${stats.trendLabel}`
                        : stats.trendLabel}
                </span>
            </div>

            <div className="erp-ledger-cell">
                <span className="erp-ledger-label">Billable hours</span>
                <span className="erp-ledger-value num text-success">{stats.billableHrs.toFixed(2)} h</span>
                <div className="space-y-1">
                    <div className="w-full h-1.5 bg-paper-3 rounded-full overflow-hidden">
                        <div
                            className="h-full bg-success transition-all"
                            style={{ width: `${Math.min(100, stats.billablePct)}%` }}
                        />
                    </div>
                    <span className="erp-ledger-meta">Client-paid work</span>
                </div>
            </div>

            <div className="erp-ledger-cell">
                <span className="erp-ledger-label">Non-billable hours</span>
                <span className="erp-ledger-value num">{stats.nonBillableHrs.toFixed(2)} h</span>
                <span className="erp-ledger-meta">Internal, HR &amp; admin work</span>
            </div>

            <div className="erp-ledger-cell">
                <span className="erp-ledger-label">Billable share</span>
                <span className="erp-ledger-value num text-accent">{stats.billablePct.toFixed(1)}%</span>
                <span className="erp-ledger-meta">Target: 75%</span>
            </div>

            <div className="erp-ledger-cell">
                <span className="erp-ledger-label">Pending verification</span>
                <span className="erp-ledger-value num text-signal-ink">{stats.pendingCount}</span>
                <span className="erp-ledger-meta">Manual entries awaiting review</span>
            </div>
        </div>
    );
};

export default TimesheetSummaryCards;
