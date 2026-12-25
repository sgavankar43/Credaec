import React, { useCallback, useEffect, useState } from 'react';
import { MonitorPlay, Pause, PauseCircle } from 'lucide-react';
import { timerService, type ActiveTimer } from '../../../services/timerService';
import { useToast } from '../../../hooks/useToast';

const LiveTrackingTab: React.FC = () => {
    const { success, error } = useToast();
    const [timers, setTimers] = useState<ActiveTimer[]>([]);

    const fetchTimers = useCallback(async () => {
        try {
            const list = await timerService.getAllActiveTimers();
            setTimers(Array.isArray(list) ? list : []);
        } catch {
            setTimers([]);
        }
    }, []);

    useEffect(() => {
        fetchTimers();
        const poll = setInterval(fetchTimers, 5000);
        const tick = setInterval(() => {
            setTimers((prev) =>
                prev.map((t) =>
                    t.status === 'RUNNING' ? { ...t, elapsedSeconds: (t.elapsedSeconds || 0) + 1 } : t
                )
            );
        }, 1000);
        return () => {
            clearInterval(poll);
            clearInterval(tick);
        };
    }, [fetchTimers]);

    const handleForceStop = async (timer: ActiveTimer) => {
        try {
            await timerService.stopTimer(timer.userId);
            setTimers((prev) => prev.filter((t) => t.userId !== timer.userId));
            success(`Timer for ${timer.userName} stopped and saved.`);
        } catch {
            error('Failed to stop timer.');
        }
    };

    const formatElapsed = (seconds: number) => {
        const h = Math.floor(seconds / 3600);
        const m = Math.floor((seconds % 3600) / 60);
        const s = seconds % 60;
        return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
    };

    if (timers.length === 0) {
        return (
            <div className="flex flex-col items-center justify-center py-14 text-muted-ink">
                <MonitorPlay className="w-10 h-10 mb-3 opacity-30" />
                <p className="text-sm font-medium text-ink">No active timers</p>
                <p className="text-xs mt-1">No employees are currently tracking live time.</p>
            </div>
        );
    }

    return (
        <div className="overflow-x-auto">
            <table className="erp-table">
                <thead>
                    <tr>
                        <th>Employee</th>
                        <th>Project &amp; stream</th>
                        <th>Category</th>
                        <th>Started</th>
                        <th>Status</th>
                        <th className="text-right">Elapsed</th>
                        <th className="text-right">Action</th>
                    </tr>
                </thead>
                <tbody>
                    {timers.map((timer) => (
                        <tr key={timer.userId}>
                            <td className="font-medium text-ink">{timer.userName}</td>
                            <td>
                                <div className="font-medium text-ink">
                                    {timer.projectCode ? `${timer.projectCode}: ` : ''}
                                    {timer.projectTitle || 'Other'}
                                </div>
                                <div className="text-xs text-muted-ink">
                                    {timer.taskCategoryName ? `${timer.taskCategoryName} · ` : ''}
                                    {timer.workType === 'CHANGE_REQUEST'
                                        ? `Change request${timer.changeRequestTitle ? `: ${timer.changeRequestTitle}` : ''}`
                                        : timer.workType === 'OTHER'
                                          ? 'Other'
                                          : 'Baseline'}
                                </div>
                            </td>
                            <td>
                                <span
                                    className={`erp-chip ${
                                        timer.isBillable !== false ? 'erp-chip-success' : 'erp-chip-neutral'
                                    }`}
                                >
                                    {timer.isBillable !== false ? 'Billable' : 'Non-billable'}
                                </span>
                            </td>
                            <td className="text-muted-ink text-xs">
                                {timer.firstStartedAt
                                    ? new Date(timer.firstStartedAt).toLocaleTimeString([], {
                                          hour: '2-digit',
                                          minute: '2-digit',
                                      })
                                    : '—'}
                            </td>
                            <td>
                                {timer.status === 'RUNNING' ? (
                                    <span className="erp-chip erp-chip-accent">Running</span>
                                ) : (
                                    <span className="erp-chip erp-chip-warning">
                                        <Pause className="w-3 h-3" />
                                        Paused
                                    </span>
                                )}
                            </td>
                            <td className="text-right font-mono font-semibold text-ink num">
                                {formatElapsed(timer.elapsedSeconds || 0)}
                            </td>
                            <td className="text-right">
                                <button
                                    type="button"
                                    onClick={() => handleForceStop(timer)}
                                    className="erp-btn erp-btn-danger min-h-[30px] text-xs"
                                >
                                    <PauseCircle className="w-3.5 h-3.5" />
                                    Force stop
                                </button>
                            </td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
};

export default LiveTrackingTab;
