import React, { useCallback, useState } from 'react';
import { timerService, type ActiveTimer } from '../../services/timerService';
import { useRefreshOnFocus } from '../../hooks/useRefreshOnFocus';

const LiveStatusTable: React.FC = () => {
    const [activeTimers, setActiveTimers] = useState<ActiveTimer[]>([]);

    const fetchTimers = useCallback(async () => {
        try {
            const timers = await timerService.getAllActiveTimers();
            setActiveTimers(Array.isArray(timers) ? timers : []);
        } catch {
            // Keep the latest known timers visible while the API is unavailable.
        }
    }, []);

    useRefreshOnFocus(fetchTimers, 15000);

    React.useEffect(() => {
        const tickInterval = setInterval(() => {
            setActiveTimers(prev =>
                prev.map(t =>
                    t.status === 'RUNNING' ? { ...t, elapsedSeconds: (t.elapsedSeconds || 0) + 1 } : t,
                ),
            );
        }, 1000);

        return () => {
            clearInterval(tickInterval);
        };
    }, []);

    const formatDuration = (seconds: number) => {
        const h = Math.floor(seconds / 3600);
        const m = Math.floor((seconds % 3600) / 60);
        const s = seconds % 60;
        return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
    };

    return (
        <div className="erp-panel overflow-hidden h-96 flex flex-col">
            <div className="px-5 py-4 border-b border-rule flex justify-between items-center">
                <div>
                    <h2 className="text-base font-semibold text-ink">Live Team Status</h2>
                    <p className="text-xs text-muted-ink">Active timers segmented by Baseline vs Change Request</p>
                </div>
                <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-success-soft text-success num">
                    {activeTimers.length} active
                </span>
            </div>

            <div className="overflow-auto flex-1">
                <table className="erp-table">
                    <thead>
                        <tr>
                            <th>Employee</th>
                            <th>Project &amp; Work Stream</th>
                            <th className="text-right">Status &amp; Elapsed</th>
                        </tr>
                    </thead>
                    <tbody>
                        {activeTimers.length > 0 ? (
                            activeTimers.map(timer => (
                                <tr key={timer.userId}>
                                    <td className="font-medium text-ink">{timer.userName}</td>
                                    <td>
                                        <div className="text-ink font-medium">
                                            {timer.projectCode ? `${timer.projectCode}: ` : ''}
                                            {timer.projectTitle || 'Other'}
                                        </div>
                                        <div className="flex items-center gap-1.5 mt-0.5">
                                            <span
                                                className={`erp-chip ${
                                                    timer.workType === 'CHANGE_REQUEST'
                                                        ? 'erp-chip-warning'
                                                        : 'erp-chip-neutral'
                                                }`}
                                            >
                                                {timer.taskCategoryName ? `${timer.taskCategoryName} · ` : ''}
                                                {timer.workType}
                                            </span>
                                            <span
                                                className={`erp-chip ${
                                                    timer.isBillable !== false ? 'erp-chip-success' : 'erp-chip-neutral'
                                                }`}
                                            >
                                                {timer.isBillable !== false ? 'Billable' : 'Non-billable'}
                                            </span>
                                            {(timer.changeRequestTitle || timer.changeTitle) && (
                                                <span className="text-xs text-muted-ink">
                                                    {timer.changeRequestTitle || timer.changeTitle}
                                                </span>
                                            )}
                                        </div>
                                    </td>
                                    <td className="text-right">
                                        <div className="inline-flex items-center gap-2.5">
                                            <span
                                                className={`px-2 py-0.5 rounded text-xs font-medium ${
                                                    timer.status === 'RUNNING'
                                                        ? 'bg-success-soft text-success'
                                                        : 'bg-warning-soft text-warning'
                                                }`}
                                            >
                                                {timer.status === 'RUNNING' ? 'Running' : 'Paused'}
                                            </span>
                                            <span className="font-mono text-xs font-semibold text-ink tabular-nums">
                                                {formatDuration(timer.elapsedSeconds || 0)}
                                            </span>
                                        </div>
                                    </td>
                                </tr>
                            ))
                        ) : (
                            <tr>
                                <td colSpan={3} className="text-center py-10 text-sm text-muted-ink">
                                    No employees currently running timers.
                                </td>
                            </tr>
                        )}
                    </tbody>
                </table>
            </div>
        </div>
    );
};

export default LiveStatusTable;
