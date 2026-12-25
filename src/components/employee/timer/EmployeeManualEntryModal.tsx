import React, { useEffect, useState } from 'react';
import { Calendar, X } from 'lucide-react';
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

interface EmployeeManualEntryModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSuccess: () => void;
    projects: EmployeeProjectSummary[];
    categories: TaskCategory[];
    defaultProjectId?: string;
}

const EmployeeManualEntryModal: React.FC<EmployeeManualEntryModalProps> = ({
    isOpen,
    onClose,
    onSuccess,
    projects,
    categories,
    defaultProjectId,
}) => {
    const { success, error } = useToast();
    const [loading, setLoading] = useState(false);
    const [workspace, setWorkspace] = useState<EmployeeProjectWorkspace | null>(null);

    const [workCategory, setWorkCategory] = useState<WorkCategory | ''>('');
    const [taskCategoryId, setTaskCategoryId] = useState('');
    const [projectId, setProjectId] = useState('');
    const [workType, setWorkType] = useState<WorkType>('OTHER');
    const [changeRequestId, setChangeRequestId] = useState('');
    const [date, setDate] = useState(format(new Date(), 'yyyy-MM-dd'));
    const [startTime, setStartTime] = useState('09:00');
    const [endTime, setEndTime] = useState('17:00');
    const [notes, setNotes] = useState('');

    useEffect(() => {
        if (!isOpen) return;
        setWorkCategory('');
        setTaskCategoryId('');
        setProjectId(defaultProjectId || '');
        setWorkType(defaultProjectId === 'OTHER' || !defaultProjectId ? 'OTHER' : 'BASELINE');
        setChangeRequestId('');
        setNotes('');
    }, [isOpen, defaultProjectId]);

    useEffect(() => {
        if (!isOpen || !projectId || projectId === 'OTHER') {
            setWorkspace(null);
            if (projectId === 'OTHER') {
                setWorkType('OTHER');
                setChangeRequestId('');
            }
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
                    setWorkType('BASELINE');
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
    }, [isOpen, projectId]);

    if (!isOpen) return null;

    const matchingCategories = categories.filter(
        (c) => !workCategory || c.workCategory === workCategory
    );
    const selectedCategory = matchingCategories.find((c) => c.id === taskCategoryId);
    const notesRequired = Boolean(selectedCategory?.isNotesRequired);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!workCategory) {
            error('Select a billing category first.');
            return;
        }
        if (!taskCategoryId) {
            error('Select a task category.');
            return;
        }
        if (!projectId) {
            error('Select a project or Other.');
            return;
        }
        if (notesRequired && !notes.trim()) {
            error(`Notes are required for "${selectedCategory?.name}".`);
            return;
        }
        setLoading(true);
        try {
            const start = parse(startTime, 'HH:mm', new Date());
            const end = parse(endTime, 'HH:mm', new Date());
            const durationMinutes = differenceInMinutes(end, start);
            if (durationMinutes <= 0) {
                error('End time must be after start time.');
                setLoading(false);
                return;
            }
            const resolvedWorkType: WorkType = projectId === 'OTHER' ? 'OTHER' : workType;
            if (resolvedWorkType === 'CHANGE_REQUEST' && !changeRequestId) {
                error('Select an assigned change request.');
                setLoading(false);
                return;
            }

            await pmsService.createTimeLog({
                projectId: projectId === 'OTHER' ? null : projectId,
                taskCategoryId: taskCategoryId === 'OTHER' ? null : taskCategoryId,
                workType: resolvedWorkType,
                changeRequestId: resolvedWorkType === 'CHANGE_REQUEST' ? changeRequestId : null,
                workCategory,
                isBillable: workCategory === 'BILLABLE',
                loggedDate: date,
                startTime: `${date}T${startTime}:00`,
                endTime: `${date}T${endTime}:00`,
                hoursLogged: Math.round((durationMinutes / 60) * 100) / 100,
                durationMs: durationMinutes * 60 * 1000,
                notes,
                source: 'MANUAL',
            });

            success('Manual entry submitted for admin verification.');
            onSuccess();
            onClose();
        } catch (err: unknown) {
            error(err instanceof Error ? err.message : 'Failed to submit manual entry.');
        } finally {
            setLoading(false);
        }
    };

    const crList = workspace?.crAssignments || [];
    const hasCore = Boolean(workspace?.coreAssignment);
    const isOtherProject = projectId === 'OTHER';
    const hasCategory = Boolean(workCategory);

    return (
        <div className="erp-modal-backdrop" onClick={onClose}>
            <div className="erp-modal w-full max-w-lg" onClick={(e) => e.stopPropagation()}>
                <div className="flex items-center justify-between px-6 py-4 border-b border-rule">
                    <div className="flex items-center gap-2">
                        <Calendar className="w-4 h-4 text-accent" />
                        <h2 className="text-base font-semibold text-ink">Submit manual time entry</h2>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label="Close modal"
                        className="p-1.5 rounded-input text-muted-ink hover:text-ink hover:bg-paper-2 transition-colors"
                    >
                        <X className="w-4 h-4" />
                    </button>
                </div>

                <form onSubmit={handleSubmit} className="p-6 space-y-4">
                    <p className="text-xs text-muted-ink bg-paper-2 border border-rule rounded-input px-3 py-2">
                        Manual entries are sent to the admin approval queue. Live timer entries are verified automatically.
                    </p>

                    <div>
                        <label htmlFor="emp-me-category" className="block text-xs font-medium text-ink-2 mb-1">
                            Billing category <span className="text-error">*</span>
                        </label>
                        <select
                            id="emp-me-category"
                            required
                            value={workCategory}
                            onChange={(e) => {
                                setWorkCategory(e.target.value as WorkCategory | '');
                                setTaskCategoryId('');
                            }}
                            className="erp-select"
                        >
                            <option value="">Select billing category…</option>
                            <option value="BILLABLE">Billable</option>
                            <option value="NON_BILLABLE">Non-billable</option>
                        </select>
                    </div>

                    {hasCategory && (
                        <>
                            <div>
                                <label htmlFor="emp-me-taskcat" className="block text-xs font-medium text-ink-2 mb-1">
                                    Task category <span className="text-error">*</span>
                                </label>
                                <select
                                    id="emp-me-taskcat"
                                    required
                                    value={taskCategoryId}
                                    onChange={(e) => setTaskCategoryId(e.target.value)}
                                    className="erp-select"
                                >
                                    <option value="">Select task type…</option>
                                    {matchingCategories.map((c) => (
                                        <option key={c.id} value={c.id}>
                                            {c.name}
                                        </option>
                                    ))}
                                    <option value="OTHER">Other</option>
                                </select>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <div>
                                    <label htmlFor="emp-me-proj" className="block text-xs font-medium text-ink-2 mb-1">
                                        Assigned project <span className="text-error">*</span>
                                    </label>
                                    <select
                                        id="emp-me-proj"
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
                                    <label htmlFor="emp-me-stream" className="block text-xs font-medium text-ink-2 mb-1">
                                        Work stream <span className="text-error">*</span>
                                    </label>
                                    <select
                                        id="emp-me-stream"
                                        value={workType}
                                        disabled={!projectId || isOtherProject}
                                        onChange={(e) => setWorkType(e.target.value as WorkType)}
                                        className="erp-select"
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
                                    <label htmlFor="emp-me-cr" className="block text-xs font-medium text-ink-2 mb-1">
                                        Assigned change request <span className="text-error">*</span>
                                    </label>
                                    <select
                                        id="emp-me-cr"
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
                                    <label htmlFor="emp-me-date" className="block text-xs font-medium text-ink-2 mb-1">
                                        Date
                                    </label>
                                    <input
                                        id="emp-me-date"
                                        type="date"
                                        required
                                        value={date}
                                        onChange={(e) => setDate(e.target.value)}
                                        className="erp-input"
                                    />
                                </div>
                                <div>
                                    <label htmlFor="emp-me-start" className="block text-xs font-medium text-ink-2 mb-1">
                                        Start time
                                    </label>
                                    <input
                                        id="emp-me-start"
                                        type="time"
                                        required
                                        value={startTime}
                                        onChange={(e) => setStartTime(e.target.value)}
                                        className="erp-input"
                                    />
                                </div>
                                <div>
                                    <label htmlFor="emp-me-end" className="block text-xs font-medium text-ink-2 mb-1">
                                        End time
                                    </label>
                                    <input
                                        id="emp-me-end"
                                        type="time"
                                        required
                                        value={endTime}
                                        onChange={(e) => setEndTime(e.target.value)}
                                        className="erp-input"
                                    />
                                </div>
                            </div>

                            <div>
                                <label htmlFor="emp-me-notes" className="block text-xs font-medium text-ink-2 mb-1">
                                    Notes {notesRequired && <span className="text-error">*</span>}
                                </label>
                                <textarea
                                    id="emp-me-notes"
                                    rows={3}
                                    required={notesRequired}
                                    value={notes}
                                    onChange={(e) => setNotes(e.target.value)}
                                    placeholder={
                                        notesRequired
                                            ? 'Notes are required for this task category…'
                                            : 'Add task notes or details…'
                                    }
                                    className="erp-input py-2 min-h-[80px] resize-y"
                                />
                            </div>
                        </>
                    )}

                    <div className="pt-2 flex justify-end gap-2 border-t border-rule">
                        <button type="button" onClick={onClose} className="erp-btn erp-btn-secondary">
                            Cancel
                        </button>
                        <button
                            type="submit"
                            disabled={loading || !hasCategory || !taskCategoryId || !projectId}
                            className="erp-btn erp-btn-primary"
                        >
                            {loading ? 'Submitting…' : 'Submit for approval'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
};

export default EmployeeManualEntryModal;
