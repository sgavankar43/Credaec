import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FileText } from 'lucide-react';
import { useAuth } from '../../../hooks/useAuth';
import { pmsService } from '../../../services/pmsService';
import type { TimeLog } from '../../../types/schema';

const RecentEntries: React.FC = () => {
    const { user } = useAuth();
    const navigate = useNavigate();
    const [logs, setLogs] = useState<TimeLog[]>([]);

    useEffect(() => {
        if (!user) return;
        pmsService
            .listTimeLogs({ employeeId: user.id })
            .then(data => setLogs(Array.isArray(data) ? data.slice(0, 6) : []))
            .catch(() => setLogs([]));
    }, [user]);

    return (
        <div className="erp-panel overflow-hidden flex flex-col">
            <div className="px-5 py-4 border-b border-rule flex items-center justify-between">
                <div>
                    <h2 className="text-base font-semibold text-ink">Recent Work Sessions</h2>
                    <p className="text-xs text-muted-ink">Latest Baseline &amp; Change Request hours synced from timer</p>
                </div>
                <button
                    type="button"
                    onClick={() => navigate('/employee/timer')}
                    className="text-sm font-medium text-accent hover:text-accent-hover transition-colors"
                >
                    Open timer
                </button>
            </div>

            {logs.length === 0 ? (
                <div className="p-8 text-center">
                    <FileText className="h-8 w-8 text-muted-ink/40 mx-auto mb-2" />
                    <p className="text-sm font-medium text-ink">No work logs recorded yet</p>
                    <p className="text-xs text-muted-ink mt-1">
                        Open any assigned project or start the live timer to begin logging hours.
                    </p>
                </div>
            ) : (
                <div className="overflow-x-auto">
                    <table className="erp-table">
                        <thead>
                            <tr>
                                <th>Date</th>
                                <th>Project &amp; Notes</th>
                                <th>Work Stream</th>
                                <th className="text-right">Hours</th>
                            </tr>
                        </thead>
                        <tbody>
                            {logs.map(log => (
                                <tr
                                    key={log.id}
                                    onClick={() => log.projectId && navigate(`/employee/projects/${log.projectId}`)}
                                    className={log.projectId ? 'cursor-pointer hover:bg-paper-2/60 transition-colors' : ''}
                                >
                                    <td className="font-mono text-xs text-ink-2 whitespace-nowrap">{log.loggedDate}</td>
                                    <td>
                                        {log.projectCode && (
                                            <div className="text-xs font-mono text-accent">{log.projectCode}</div>
                                        )}
                                        <div className="font-medium text-ink">{log.projectTitle || 'Other'}</div>
                                        {log.notes && (
                                            <div className="text-xs text-muted-ink truncate max-w-xs">{log.notes}</div>
                                        )}
                                    </td>
                                    <td>
                                        {log.taskCategoryName && (
                                            <div className="text-xs font-medium text-ink mb-0.5">{log.taskCategoryName}</div>
                                        )}
                                        <span
                                            className={`erp-chip ${
                                                log.workType === 'CHANGE_REQUEST'
                                                    ? 'erp-chip-warning'
                                                    : 'erp-chip-neutral'
                                            }`}
                                        >
                                            {log.workType}
                                        </span>
                                        {(log.changeRequestTitle || log.changeTitle) && (
                                            <div className="text-[11px] text-muted-ink mt-0.5">
                                                {log.changeRequestTitle || log.changeTitle}
                                            </div>
                                        )}
                                    </td>
                                    <td className="text-right font-mono tabular-nums font-semibold text-ink whitespace-nowrap">
                                        {log.hoursLogged.toFixed(2)}h
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}
        </div>
    );
};

export default RecentEntries;
