import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Clock, GitPullRequest, Pause, Play, Plus, Square } from 'lucide-react';
import { pmsService } from '../../services/pmsService';
import { useTimer } from '../../hooks/useTimer';
import { useToast } from '../../hooks/useToast';
import { formatCurrency } from '../../lib/currency';
import { cn } from '../../lib/utils';
import type { EmployeeProjectWorkspace, WorkType } from '../../types/schema';

function formatClock(totalSeconds: number): string {
    const secs = Math.max(0, Math.floor(totalSeconds));
    const h = Math.floor(secs / 3600);
    const m = Math.floor((secs % 3600) / 60);
    const s = secs % 60;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

const EmployeeProjectDetail: React.FC = () => {
    const { id } = useParams<{ id: string }>();
    const navigate = useNavigate();
    const timer = useTimer();
    const { success, error } = useToast();

    const [workspace, setWorkspace] = useState<EmployeeProjectWorkspace | null>(null);
    const [loading, setLoading] = useState(true);

    const [workType, setWorkType] = useState<WorkType>('BASELINE');
    const [changeRequestId, setChangeRequestId] = useState<string>('');
    const [timerNotes, setTimerNotes] = useState('');

    // Manual time log
    const [manualHours, setManualHours] = useState('');
    const [manualDate, setManualDate] = useState(new Date().toISOString().slice(0, 10));
    const [manualNotes, setManualNotes] = useState('');
    const [savingLog, setSavingLog] = useState(false);

    const loadWorkspace = useCallback(async (initializeDefaults = false) => {
        if (!id) return;
        try {
            const data = await pmsService.getEmployeeProjectWorkspace(id);
            setWorkspace(data);
            if (initializeDefaults) {
                if (!data.coreAssignment && data.crAssignments.length > 0) {
                    setWorkType('CHANGE_REQUEST');
                    setChangeRequestId(data.crAssignments[0].changeRequestId);
                } else if (data.crAssignments.length > 0) {
                    setChangeRequestId(data.crAssignments[0].changeRequestId);
                }
            }
        } catch {
            error('You do not have access to this project workspace.');
            navigate('/employee/projects', { replace: true });
        } finally {
            setLoading(false);
        }
    }, [id, error, navigate]);

    useEffect(() => {
        void loadWorkspace(true);
    }, [loadWorkspace]);

    if (loading) {
        return (
            <div className="erp-page">
                <div className="erp-panel p-10 text-center text-sm text-muted-ink">Loading project workspace…</div>
            </div>
        );
    }

    if (!workspace) return null;

    const { project, coreAssignment, crAssignments, compensation, hours, timeLogs } = workspace;
    const isTimerOnThisProject = timer.isActive && timer.projectId === id;

    const handleStart = async () => {
        if (!id) return;
        if (workType === 'CHANGE_REQUEST' && !changeRequestId) {
            error('Select which Change Request you are working on.');
            return;
        }
        const started = await timer.start({
            projectId: id,
            workType,
            changeRequestId: workType === 'CHANGE_REQUEST' ? changeRequestId : null,
            notes: timerNotes,
        });
        if (started) {
            success(`Timer running on ${workType === 'CHANGE_REQUEST' ? 'Change Request' : 'Baseline'} stream.`);
        } else {
            error('Could not start timer.');
        }
    };

    const handleStop = async () => {
        const saved = await timer.stop(timerNotes);
        setTimerNotes('');
        if (saved) {
            success(`Saved ${saved.hoursLogged.toFixed(2)}h session.`);
        }
        await loadWorkspace();
    };

    const handleManualLog = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!id) return;
        const hrs = Number(manualHours);
        if (!Number.isFinite(hrs) || hrs <= 0) {
            error('Enter valid hours greater than 0.');
            return;
        }
        if (workType === 'CHANGE_REQUEST' && !changeRequestId) {
            error('Select the Change Request for this manual log.');
            return;
        }
        setSavingLog(true);
        try {
            await pmsService.createTimeLog({
                projectId: id,
                workType,
                changeRequestId: workType === 'CHANGE_REQUEST' ? changeRequestId : null,
                hoursLogged: hrs,
                loggedDate: manualDate,
                notes: manualNotes.trim(),
            });
            success(`Logged ${hrs}h to ${workType}.`);
            setManualHours('');
            setManualNotes('');
            await loadWorkspace();
        } catch (err) {
            error(err instanceof Error ? err.message : 'Failed to log hours');
        } finally {
            setSavingLog(false);
        }
    };

    return (
        <div className="erp-page">
            <div className="erp-page-header">
                <div className="space-y-1">
                    <Link
                        to="/employee/projects"
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-ink hover:text-accent"
                    >
                        <ArrowLeft className="w-3.5 h-3.5" />
                        Back to My Projects
                    </Link>
                    <div className="flex flex-wrap items-center gap-3">
                        <span className="text-sm font-mono font-semibold text-accent">{project.projectCode}</span>
                        <h1 className="erp-page-title">{project.title}</h1>
                        <span
                            className={cn(
                                'erp-chip',
                                project.status === 'ACTIVE' ? 'erp-chip-success' : 'erp-chip-neutral',
                            )}
                        >
                            {project.status}
                        </span>
                    </div>
                    <p className="erp-page-subtitle">
                        Client: {project.clientName} | Timeline: {project.startDate || 'TBD'} to{' '}
                        {project.endDate || 'Ongoing'}
                    </p>
                </div>
            </div>

            <div className="erp-ledger">
                <div className="erp-ledger-cell">
                    <span className="erp-ledger-label">Core Fixed Base Pay</span>
                    <div className="erp-ledger-value text-ink">
                        {formatCurrency(compensation.projectBasePay, 'INR', 0)}
                    </div>
                    <span className="text-xs text-muted-ink">
                        {coreAssignment ? `${coreAssignment.assignedRole} (${coreAssignment.payoutStatus})` : 'CR specialist only'}
                    </span>
                </div>
                <div className="erp-ledger-cell">
                    <span className="erp-ledger-label">Change Request Pay</span>
                    <div className="erp-ledger-value text-ink">
                        {formatCurrency(compensation.lastMinuteChangePay, 'INR', 0)}
                    </div>
                    <span className="text-xs text-muted-ink">{crAssignments.length} CR task(s) assigned</span>
                </div>
                <div className="erp-ledger-cell">
                    <span className="erp-ledger-label">Total Project Earnings</span>
                    <div className="erp-ledger-value text-success">
                        {formatCurrency(compensation.totalCompensation, 'INR', 0)}
                    </div>
                    <span className="text-xs text-muted-ink">Base + Differential Pay</span>
                </div>
                <div className="erp-ledger-cell">
                    <span className="erp-ledger-label">My Logged Hours</span>
                    <div className="erp-ledger-value text-ink">{hours.totalHoursLogged.toFixed(2)}h</div>
                    <span className="text-xs text-muted-ink">
                        {hours.baseHoursLogged.toFixed(1)}h base + {hours.crHoursLogged.toFixed(1)}h CR
                    </span>
                </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Live Timer Controls */}
                <div className="erp-panel p-6 space-y-5">
                    <div className="flex items-center justify-between border-b border-rule pb-3">
                        <div>
                            <h2 className="text-base font-semibold text-ink">Project Timer</h2>
                            <p className="text-xs text-muted-ink">
                                Tag live work as Baseline delivery or a specific Change Request
                            </p>
                        </div>
                        <span className="font-mono text-2xl font-bold text-ink tabular-nums">
                            {isTimerOnThisProject ? formatClock(timer.elapsedSeconds) : '00:00:00'}
                        </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                            <label className="block text-xs font-medium text-ink-2 mb-1">Work Stream</label>
                            <select
                                value={workType}
                                onChange={e => setWorkType(e.target.value as WorkType)}
                                className="erp-select w-full"
                            >
                                {coreAssignment && <option value="BASELINE">Baseline Scope</option>}
                                {crAssignments.length > 0 && (
                                    <option value="CHANGE_REQUEST">Change Request</option>
                                )}
                            </select>
                        </div>

                        {workType === 'CHANGE_REQUEST' && (
                            <div>
                                <label className="block text-xs font-medium text-ink-2 mb-1">Change Request</label>
                                <select
                                    value={changeRequestId}
                                    onChange={e => setChangeRequestId(e.target.value)}
                                    className="erp-select w-full"
                                >
                                    {crAssignments.map(cr => (
                                        <option key={cr.changeRequestId} value={cr.changeRequestId}>
                                            {cr.title}
                                        </option>
                                    ))}
                                </select>
                            </div>
                        )}
                    </div>

                    <div>
                        <label className="block text-xs font-medium text-ink-2 mb-1">Session Notes</label>
                        <input
                            type="text"
                            value={timerNotes}
                            onChange={e => setTimerNotes(e.target.value)}
                            placeholder="Drawing sheet, clash model zone, or revision tag…"
                            className="erp-input w-full"
                        />
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                        {isTimerOnThisProject ? (
                            <>
                                {timer.isRunning ? (
                                    <button
                                        type="button"
                                        onClick={() => timer.pause()}
                                        className="erp-btn erp-btn-secondary"
                                    >
                                        <Pause className="w-4 h-4" />
                                        Pause
                                    </button>
                                ) : (
                                    <button
                                        type="button"
                                        onClick={() => timer.resume()}
                                        className="erp-btn erp-btn-primary"
                                    >
                                        <Play className="w-4 h-4" />
                                        Resume
                                    </button>
                                )}
                                <button
                                    type="button"
                                    onClick={handleStop}
                                    className="erp-btn bg-error text-white hover:opacity-90"
                                >
                                    <Square className="w-4 h-4 fill-current" />
                                    Stop &amp; Save Session
                                </button>
                            </>
                        ) : (
                            <button type="button" onClick={handleStart} className="erp-btn erp-btn-primary">
                                <Play className="w-4 h-4" />
                                {timer.isActive ? 'Switch Timer to This Project' : 'Start Live Timer'}
                            </button>
                        )}
                    </div>
                </div>

                {/* Manual Time Entry */}
                <div className="erp-panel p-6 space-y-4">
                    <div className="border-b border-rule pb-3">
                        <h2 className="text-base font-semibold text-ink">Manual Time Log</h2>
                        <p className="text-xs text-muted-ink">
                            Record completed hours under Baseline or Change Request ({workType})
                        </p>
                    </div>
                    <form onSubmit={handleManualLog} className="space-y-4">
                        <div className="grid grid-cols-2 gap-4">
                            <div>
                                <label className="block text-xs font-medium text-ink-2 mb-1">Hours Worked</label>
                                <input
                                    type="number"
                                    step="0.25"
                                    min="0.25"
                                    required
                                    value={manualHours}
                                    onChange={e => setManualHours(e.target.value)}
                                    placeholder="e.g. 2.5"
                                    className="erp-input w-full font-mono"
                                />
                            </div>
                            <div>
                                <label className="block text-xs font-medium text-ink-2 mb-1">Work Date</label>
                                <input
                                    type="date"
                                    required
                                    value={manualDate}
                                    onChange={e => setManualDate(e.target.value)}
                                    className="erp-input w-full"
                                />
                            </div>
                        </div>
                        <div>
                            <label className="block text-xs font-medium text-ink-2 mb-1">Notes</label>
                            <input
                                type="text"
                                value={manualNotes}
                                onChange={e => setManualNotes(e.target.value)}
                                placeholder="Summary of deliverable work…"
                                className="erp-input w-full"
                            />
                        </div>
                        <button type="submit" disabled={savingLog} className="erp-btn erp-btn-secondary">
                            <Plus className="w-4 h-4" />
                            {savingLog ? 'Logging…' : `Log Hours to ${workType}`}
                        </button>
                    </form>
                </div>
            </div>

            {crAssignments.length > 0 && (
                <div className="erp-panel overflow-hidden">
                    <div className="px-5 py-3.5 border-b border-rule bg-paper-2/40 flex items-center gap-2">
                        <GitPullRequest className="w-4 h-4 text-accent" />
                        <h2 className="text-sm font-semibold text-ink">My Assigned Change Requests</h2>
                    </div>
                    <div className="overflow-x-auto">
                        <table className="erp-table">
                            <thead>
                                <tr>
                                    <th>Change Request</th>
                                    <th>Pay Model</th>
                                    <th className="text-right">Extra Pay (INR)</th>
                                    <th>Payout Status</th>
                                </tr>
                            </thead>
                            <tbody>
                                {crAssignments.map(cr => (
                                    <tr key={cr.id}>
                                        <td>
                                            <div className="font-semibold text-ink">{cr.title}</div>
                                            {cr.description && (
                                                <div className="text-xs text-muted-ink">{cr.description}</div>
                                            )}
                                        </td>
                                        <td>
                                            <span className="erp-chip erp-chip-neutral">{cr.payModel}</span>
                                        </td>
                                        <td className="text-right font-mono font-semibold text-ink">
                                            {formatCurrency(cr.extraPayAmount, 'INR', 0)}
                                        </td>
                                        <td>
                                            <span className="erp-chip erp-chip-accent">{cr.payoutStatus}</span>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}

            <div className="erp-panel overflow-hidden">
                <div className="px-5 py-3.5 border-b border-rule bg-paper-2/40 flex items-center gap-2">
                    <Clock className="w-4 h-4 text-accent" />
                    <h2 className="text-sm font-semibold text-ink">My Time Logs on This Project</h2>
                </div>
                {timeLogs.length === 0 ? (
                    <div className="p-8 text-center text-sm text-muted-ink">No time logs recorded yet.</div>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="erp-table">
                            <thead>
                                <tr>
                                    <th>Date</th>
                                    <th>Work Stream</th>
                                    <th>Notes</th>
                                    <th className="text-right">Hours</th>
                                </tr>
                            </thead>
                            <tbody>
                                {timeLogs.map(log => (
                                    <tr key={log.id}>
                                        <td className="font-mono text-xs text-ink-2">{log.loggedDate}</td>
                                        <td>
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
                                        <td className="text-xs text-ink-2">{log.notes || '-'}</td>
                                        <td className="text-right font-mono font-semibold text-ink">
                                            {log.hoursLogged.toFixed(2)}h
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>
        </div>
    );
};

export default EmployeeProjectDetail;
