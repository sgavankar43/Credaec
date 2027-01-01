import React, { useEffect, useMemo, useState } from 'react';
import { Calendar, Clock, Send } from 'lucide-react';
import { differenceInMinutes, format, parse } from 'date-fns';
import { pmsService } from '../../../services/pmsService';
import { useToast } from '../../../hooks/useToast';
import type {
    EmployeeProjectSummary,
    EmployeeProjectWorkspace,
    TaskCategory,
    WorkCategory,
    WorkType,
} from '../../../types/schema';

interface EmployeeManualEntryFormProps {
    projects: EmployeeProjectSummary[];
    categories: TaskCategory[];
    defaultProjectId?: string;
    onSuccess: () => void;
    onSwitchToLive?: () => void;
    isTimerRunning?: boolean;
}

const EmployeeManualEntryForm: React.FC<EmployeeManualEntryFormProps> = ({
    projects,
    categories,
    defaultProjectId,
    onSuccess,
    onSwitchToLive,
    isTimerRunning = false,
}) => {
    const { success, error } = useToast();
    const [loading, setLoading] = useState(false);
    const [workspace, setWorkspace] = useState<EmployeeProjectWorkspace | null>(null);

    const [workCategory, setWorkCategory] = useState<WorkCategory>('BILLABLE');
    const [taskCategoryId, setTaskCategoryId] = useState('');
    const [projectId, setProjectId] = useState(() => defaultProjectId || (projects[0]?.id ?? 'OTHER'));
    const [workType, setWorkType] = useState<WorkType>(() =>
        !defaultProjectId || defaultProjectId === 'OTHER' ? 'OTHER' : 'BASELINE',
    );
    const [changeRequestId, setChangeRequestId] = useState('');
    const [date, setDate] = useState(() => format(new Date(), 'yyyy-MM-dd'));
    const [startTime, setStartTime] = useState('09:00');
    const [endTime, setEndTime] = useState('11:00');
    const [notes, setNotes] = useState('');

    useEffect(() => {
        if (projectId) return;
        if (defaultProjectId) {
            setProjectId(defaultProjectId);
        } else if (projects.length > 0) {
            setProjectId(projects[0].id);
        }
    }, [defaultProjectId, projects, projectId]);

    useEffect(() => {
        if (!projectId || projectId === 'OTHER') {
            setWorkspace(null);
            setWorkType('OTHER');
            setChangeRequestId('');
            return;
        }
        let cancelled = false;
        pmsService
            .getEmployeeProjectWorkspace(projectId)
            .then((ws) => {
                if (cancelled) return;
                setWorkspace(ws);
                if (!ws.coreAssignment && ws.crAssignments.length > 0) {
                    setWorkType('CHANGE_REQUEST');
                    setChangeRequestId(ws.crAssignments[0].changeRequestId);
                } else if (ws.coreAssignment) {
                    setWorkType((prev) =>
                        prev === 'CHANGE_REQUEST' && ws.crAssignments.length === 0 ? 'BASELINE' : prev === 'OTHER' ? 'BASELINE' : prev,
                    );
                    setChangeRequestId(ws.crAssignments[0]?.changeRequestId || '');
                } else {
                    setWorkType('OTHER');
                    setChangeRequestId('');
                }
            })
            .catch(() => {
                if (!cancelled) setWorkspace(null);
            });
        return () => {
            cancelled = true;
        };
    }, [projectId]);

    const billableCategories = useMemo(
        () => categories.filter((c) => c.workCategory === 'BILLABLE'),
        [categories],
    );
    const nonBillableCategories = useMemo(
        () => categories.filter((c) => c.workCategory === 'NON_BILLABLE'),
        [categories],
    );
    const selectedCategory = categories.find((c) => c.id === taskCategoryId);
    const effectiveWorkCategory: WorkCategory = selectedCategory ? selectedCategory.workCategory : workCategory;
    const notesRequired = Boolean(selectedCategory?.isNotesRequired);

    useEffect(() => {
        if (!taskCategoryId || taskCategoryId === 'OTHER') return;
        const found = categories.find((c) => c.id === taskCategoryId);
        if (!found) {
            setTaskCategoryId('');
        } else if (found.workCategory !== workCategory) {
            setWorkCategory(found.workCategory);
        }
    }, [categories, taskCategoryId, workCategory]);

    const durationMinutes = useMemo(() => {
        if (!startTime || !endTime) return 0;
        const start = parse(startTime, 'HH:mm', new Date());
        const end = parse(endTime, 'HH:mm', new Date());
        if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return 0;
        return differenceInMinutes(end, start);
    }, [startTime, endTime]);

    const computedHours = durationMinutes > 0 ? Math.round((durationMinutes / 60) * 100) / 100 : 0;

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!taskCategoryId) {
            error('Select a task category.');
            return;
        }
        if (!projectId) {
            error('Select a project or Other.');
            return;
        }
        if (durationMinutes <= 0) {
            error('End time must be after start time.');
            return;
        }
        if (computedHours > 24) {
            error('Manual entry cannot exceed 24 hours.');
            return;
        }
        if (notesRequired && !notes.trim()) {
            error(`Notes are required for "${selectedCategory?.name}".`);
            return;
        }
        const resolvedWorkType: WorkType = projectId === 'OTHER' ? 'OTHER' : workType;
        if (resolvedWorkType === 'CHANGE_REQUEST' && !changeRequestId) {
            error('Select an assigned change request.');
            return;
        }

        setLoading(true);
        try {
            const startIso = new Date(`${date}T${startTime}:00`).toISOString();
            const endIso = new Date(`${date}T${endTime}:00`).toISOString();
            await pmsService.createTimeLog({
                projectId: projectId === 'OTHER' ? null : projectId,
                taskCategoryId: !taskCategoryId || taskCategoryId === 'OTHER' ? null : taskCategoryId,
                workType: resolvedWorkType,
                changeRequestId: resolvedWorkType === 'CHANGE_REQUEST' ? changeRequestId : null,
                workCategory: effectiveWorkCategory,
                isBillable: effectiveWorkCategory === 'BILLABLE',
                loggedDate: date,
                startTime: startIso,
                endTime: endIso,
                hoursLogged: computedHours,
                durationMs: durationMinutes * 60 * 1000,
                notes: notes.trim(),
                source: 'MANUAL',
            });

            success(`Submitted ${computedHours.toFixed(2)}h manual entry for admin approval.`);
            setNotes('');
            onSuccess();
        } catch (err: unknown) {
            error(err instanceof Error ? err.message : 'Failed to submit manual entry.');
        } finally {
            setLoading(false);
        }
    };

    const crList = workspace?.crAssignments || [];
    const hasCore = Boolean(workspace?.coreAssignment);
    const isOtherProject = projectId === 'OTHER';

    return (
        <div className="erp-panel overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 border-b border-rule bg-paper-2/40">
                <div className="flex items-center gap-2">
                    <Calendar className="w-4 h-4 text-accent shrink-0" />
                    <div>
                        <h2 className="text-base font-semibold text-ink">Manual Time Entry</h2>
                        <p className="text-xs text-muted-ink">
                            Submitted entries go to Admin Approvals. Live timer sessions are auto-approved and open for review.
                        </p>
                    </div>
                </div>
                <span className="erp-chip erp-chip-warning">Requires Admin Approval</span>
            </div>

            {isTimerRunning && (
                <div className="mx-6 mt-4 px-3 py-2 text-xs bg-accent-soft text-ink border border-rule rounded-input flex flex-wrap items-center justify-between gap-2">
                    <span>Your live timer is still running in the background.</span>
                    {onSwitchToLive && (
                        <button
                            type="button"
                            onClick={onSwitchToLive}
                            className="font-medium text-accent hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-sm"
                        >
                            Return to Live Timer
                        </button>
                    )}
                </div>
            )}

            <form onSubmit={handleSubmit} className="p-6 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                        <label htmlFor="manual-task-category" className="block text-xs font-medium text-ink-2 mb-1">
                            Task Category <span className="text-error">*</span>
                        </label>
                        <select
                            id="manual-task-category"
                            required
                            value={taskCategoryId}
                            onChange={(e) => {
                                const nextId = e.target.value;
                                setTaskCategoryId(nextId);
                                const nextCat = categories.find((c) => c.id === nextId);
                                if (nextCat) {
                                    setWorkCategory(nextCat.workCategory);
                                }
                            }}
                            className="erp-select focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                            <option value="">Select task category…</option>
                            {billableCategories.length > 0 && (
                                <optgroup label="Billable">
                                    {billableCategories.map((c) => (
                                        <option key={c.id} value={c.id}>
                                            {c.name}
                                        </option>
                                    ))}
                                </optgroup>
                            )}
                            {nonBillableCategories.length > 0 && (
                                <optgroup label="Non-billable">
                                    {nonBillableCategories.map((c) => (
                                        <option key={c.id} value={c.id}>
                                            {c.name}
                                        </option>
                                    ))}
                                </optgroup>
                            )}
                            <option value="OTHER">Other (uncategorized)</option>
                        </select>
                        {categories.length === 0 && (
                            <p className="text-xs text-muted-ink mt-1">
                                No active admin task categories configured yet.
                            </p>
                        )}
                    </div>

                    <div>
                        <label htmlFor="manual-work-category" className="block text-xs font-medium text-ink-2 mb-1">
                            Billing Category <span className="text-error">*</span>
                        </label>
                        <select
                            id="manual-work-category"
                            required
                            disabled={Boolean(selectedCategory)}
                            value={effectiveWorkCategory}
                            onChange={(e) => setWorkCategory(e.target.value as WorkCategory)}
                            className="erp-select focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-60 disabled:cursor-not-allowed"
                        >
                            <option value="BILLABLE">Billable</option>
                            <option value="NON_BILLABLE">Non-billable</option>
                        </select>
                        {selectedCategory && (
                            <p className="text-xs text-muted-ink mt-1">
                                Set by admin task category.
                            </p>
                        )}
                    </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                        <label htmlFor="manual-project" className="block text-xs font-medium text-ink-2 mb-1">
                            Project <span className="text-error">*</span>
                        </label>
                        <select
                            id="manual-project"
                            required
                            value={projectId}
                            onChange={(e) => {
                                setProjectId(e.target.value);
                                setChangeRequestId('');
                            }}
                            className="erp-select"
                        >
                            <option value="">Select project…</option>
                            {projects.map((p) => (
                                <option key={p.id} value={p.id}>
                                    {p.projectCode}: {p.title}
                                </option>
                            ))}
                            <option value="OTHER">Other</option>
                        </select>
                    </div>

                    <div>
                        <label htmlFor="manual-work-stream" className="block text-xs font-medium text-ink-2 mb-1">
                            Work Stream <span className="text-error">*</span>
                        </label>
                        <select
                            id="manual-work-stream"
                            value={workType}
                            disabled={!projectId || isOtherProject}
                            onChange={(e) => setWorkType(e.target.value as WorkType)}
                            className="erp-select focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                            {!isOtherProject && hasCore && <option value="BASELINE">Baseline</option>}
                            {!isOtherProject && crList.length > 0 && (
                                <option value="CHANGE_REQUEST">Change request</option>
                            )}
                            <option value="OTHER">Other</option>
                        </select>
                    </div>
                </div>

                {!isOtherProject && workType === 'CHANGE_REQUEST' && crList.length > 0 && (
                    <div>
                        <label htmlFor="manual-cr" className="block text-xs font-medium text-ink-2 mb-1">
                            Assigned Change Request <span className="text-error">*</span>
                        </label>
                        <select
                            id="manual-cr"
                            required
                            value={changeRequestId}
                            onChange={(e) => setChangeRequestId(e.target.value)}
                            className="erp-select"
                        >
                            {crList.map((cr) => (
                                <option key={cr.changeRequestId} value={cr.changeRequestId}>
                                    {cr.title}
                                </option>
                            ))}
                        </select>
                    </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                        <label htmlFor="manual-date" className="block text-xs font-medium text-ink-2 mb-1">
                            Work Date <span className="text-error">*</span>
                        </label>
                        <input
                            id="manual-date"
                            type="date"
                            required
                            value={date}
                            onChange={(e) => setDate(e.target.value)}
                            className="erp-input"
                        />
                    </div>
                    <div>
                        <label htmlFor="manual-start-time" className="block text-xs font-medium text-ink-2 mb-1">
                            Start Time <span className="text-error">*</span>
                        </label>
                        <input
                            id="manual-start-time"
                            type="time"
                            required
                            value={startTime}
                            onChange={(e) => setStartTime(e.target.value)}
                            className="erp-input font-mono"
                        />
                    </div>
                    <div>
                        <label htmlFor="manual-end-time" className="block text-xs font-medium text-ink-2 mb-1">
                            End Time <span className="text-error">*</span>
                        </label>
                        <input
                            id="manual-end-time"
                            type="time"
                            required
                            value={endTime}
                            onChange={(e) => setEndTime(e.target.value)}
                            className="erp-input font-mono"
                        />
                    </div>
                </div>

                <div className="flex items-center justify-between px-3 py-2 rounded-input border border-rule bg-paper-2 text-xs">
                    <span className="inline-flex items-center gap-1.5 text-muted-ink">
                        <Clock className="w-3.5 h-3.5" />
                        Calculated duration
                    </span>
                    <span className={`font-mono font-semibold ${computedHours > 0 ? 'text-ink' : 'text-error'}`}>
                        {computedHours > 0 ? `${computedHours.toFixed(2)}h (${durationMinutes} min)` : 'End time must be after start'}
                    </span>
                </div>

                <div>
                    <label htmlFor="manual-notes" className="block text-xs font-medium text-ink-2 mb-1">
                        Notes {notesRequired && <span className="text-error">*</span>}
                    </label>
                    <textarea
                        id="manual-notes"
                        rows={3}
                        required={notesRequired}
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        placeholder={
                            notesRequired
                                ? 'Notes are required for this task category…'
                                : 'Describe the completed deliverable or activity…'
                        }
                        className="erp-input min-h-[80px] resize-y"
                    />
                </div>

                <div className="pt-2 flex flex-wrap items-center justify-end gap-2 border-t border-rule">
                    <button
                        type="submit"
                        disabled={loading || computedHours <= 0 || !projectId || !taskCategoryId}
                        className="erp-btn erp-btn-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-1 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                        <Send className="w-4 h-4" />
                        {loading ? 'Submitting…' : 'Submit Manual Entry for Approval'}
                    </button>
                </div>
            </form>
        </div>
    );
};

export default EmployeeManualEntryForm;
