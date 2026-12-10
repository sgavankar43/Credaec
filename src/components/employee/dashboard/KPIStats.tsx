import React, { useCallback, useEffect, useState } from 'react';
import { endOfWeek, isSameDay, isWithinInterval, parseISO, startOfWeek } from 'date-fns';
import { useAuth } from '../../../hooks/useAuth';
import { useTimer } from '../../../hooks/useTimer';
import { pmsService } from '../../../services/pmsService';
import { formatDuration } from '../../../lib/duration';
import { formatCurrency } from '../../../lib/currency';
import type { EmployeeProjectSummary, TimeLog } from '../../../types/schema';

const KPIStats: React.FC = () => {
    const { user } = useAuth();
    const timer = useTimer();
    const [logs, setLogs] = useState<TimeLog[]>([]);
    const [projects, setProjects] = useState<EmployeeProjectSummary[]>([]);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState(false);

    const loadData = useCallback(async () => {
        if (!user) return;
        try {
            const [logRows, projRows] = await Promise.all([
                pmsService.listTimeLogs({ employeeId: user.id }),
                pmsService.listEmployeeProjects(),
            ]);
            setLogs(Array.isArray(logRows) ? logRows : []);
            setProjects(Array.isArray(projRows) ? projRows : []);
            setLoadError(false);
        } catch {
            setLoadError(true);
        } finally {
            setLoading(false);
        }
    }, [user]);

    useEffect(() => {
        loadData();
    }, [loadData]);

    if (loading) {
        return (
            <section aria-label="Loading employee metrics" className="erp-ledger overflow-hidden">
                {Array.from({ length: 4 }).map((_, idx) => (
                    <div key={idx} className="erp-ledger-cell">
                        <div className="h-3.5 w-24 bg-paper-3 rounded" />
                        <div className="h-7 w-20 bg-paper-3 rounded my-1" />
                        <div className="h-3 w-28 bg-paper-2 rounded" />
                    </div>
                ))}
            </section>
        );
    }

    if (loadError) {
        return (
            <section
                aria-label="Employee metrics error"
                className="erp-panel p-4 flex items-center justify-between gap-4 border-error/40 bg-error-soft"
            >
                <p className="text-sm text-error">Could not load your project and time summary.</p>
                <button type="button" onClick={loadData} className="erp-btn erp-btn-secondary min-h-[32px] text-xs">
                    Retry
                </button>
            </section>
        );
    }

    const today = new Date();
    const liveSeconds = timer.isActive ? timer.elapsedSeconds : 0;

    const todayLogs = logs.filter(l => l.loggedDate && isSameDay(parseISO(l.loggedDate), today));
    const todaySeconds =
        Math.round(todayLogs.reduce((acc, l) => acc + Number(l.hoursLogged || 0) * 3600, 0)) + liveSeconds;

    const weekStart = startOfWeek(today, { weekStartsOn: 1 });
    const weekEnd = endOfWeek(today, { weekStartsOn: 1 });
    const weekLogs = logs.filter(
        l => l.loggedDate && isWithinInterval(parseISO(l.loggedDate), { start: weekStart, end: weekEnd }),
    );
    const weekSeconds =
        Math.round(weekLogs.reduce((acc, l) => acc + Number(l.hoursLogged || 0) * 3600, 0)) + liveSeconds;

    const basePay = projects.reduce((s, p) => s + Number(p.projectBasePay || 0), 0);
    const crPay = projects.reduce((s, p) => s + Number(p.lastMinuteChangePay || 0), 0);
    const totalComp = basePay + crPay;
    const totalCrCount = projects.reduce((s, p) => s + Number(p.crAssignedCount || 0), 0);

    return (
        <section aria-label="Employee summary metrics" className="erp-ledger overflow-hidden">
            <div className="erp-ledger-cell">
                <span className="erp-ledger-label">Today Logged</span>
                <span className="erp-ledger-value text-ink">{formatDuration(todaySeconds)}</span>
                <span className="text-xs text-muted-ink num">
                    {todayLogs.length} saved session(s){timer.isActive ? ' + live timer' : ''}
                </span>
            </div>
            <div className="erp-ledger-cell">
                <span className="erp-ledger-label">This Week Logged</span>
                <span className="erp-ledger-value text-ink">{formatDuration(weekSeconds)}</span>
                <span className="text-xs text-muted-ink num">{weekLogs.length} weekly entries</span>
            </div>
            <div className="erp-ledger-cell">
                <span className="erp-ledger-label">Assigned Projects</span>
                <span className="erp-ledger-value text-ink">{projects.length}</span>
                <span className="text-xs text-muted-ink">{totalCrCount} change request task(s)</span>
            </div>
            <div className="erp-ledger-cell">
                <span className="erp-ledger-label">Assigned Compensation</span>
                <span className="erp-ledger-value text-success">{formatCurrency(totalComp, 'INR', 0)}</span>
                <span className="text-xs text-muted-ink">
                    {formatCurrency(basePay, 'INR', 0)} base + {formatCurrency(crPay, 'INR', 0)} CR
                </span>
            </div>
        </section>
    );
};

export default KPIStats;
