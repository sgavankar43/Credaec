import React, { useEffect, useState } from 'react';
import { Clock, X } from 'lucide-react';
import { differenceInMinutes, format, parse } from 'date-fns';
import { apiClient } from '../../../services/apiClient';
import { pmsService } from '../../../services/pmsService';
import { useToast } from '../../../hooks/useToast';
import type {
    ChangeRequest,
    Project,
    TaskCategory,
    TimeLogStatus,
    User,
    WorkCategory,
    WorkType,
} from '../../../types/schema';

interface ManualEntryModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSuccess?: () => void;
    defaultEmployeeId?: string;
}

const ManualEntryModal: React.FC<ManualEntryModalProps> = ({
    isOpen,
    onClose,
    onSuccess,
    defaultEmployeeId,
}) => {
    const { error, success } = useToast();
    const [loading, setLoading] = useState(false);
    const [employees, setEmployees] = useState<User[]>([]);
    const [projects, setProjects] = useState<Project[]>([]);
    const [categories, setCategories] = useState<TaskCategory[]>([]);
    const [changeRequests, setChangeRequests] = useState<ChangeRequest[]>([]);

    const [formData, setFormData] = useState({
        workCategory: '' as WorkCategory | '',
        taskCategoryId: '',
        employeeId: '',
        projectId: '',
        workType: 'OTHER' as WorkType,
        changeRequestId: '',
        status: 'APPROVED' as TimeLogStatus,
        date: format(new Date(), 'yyyy-MM-dd'),
        startTime: '09:00',
        endTime: '17:00',
        notes: '',
    });

    useEffect(() => {
        if (!isOpen) return;
        Promise.all([
            apiClient.get<User[]>('/users').catch(() => []),
            pmsService.listAdminProjects().catch(() => []),
            pmsService.listTaskCategories().catch(() => []),
        ]).then(([users, projList, catList]) => {
            setEmployees(users.filter((u) => u.role === 'EMPLOYEE').sort((a, b) => a.name.localeCompare(b.name)));
            setProjects(projList);
            setCategories(Array.isArray(catList) ? catList : []);
        });
        setFormData((prev) => ({
            ...prev,
            employeeId: defaultEmployeeId || prev.employeeId,
        }));
    }, [isOpen, defaultEmployeeId]);

    useEffect(() => {
        if (!isOpen || !formData.projectId || formData.projectId === 'OTHER') {
            setChangeRequests([]);
            return;
        }
        pmsService
            .listChangeRequests(formData.projectId)
            .then(setChangeRequests)
            .catch(() => setChangeRequests([]));
    }, [isOpen, formData.projectId]);

    if (!isOpen) return null;

    const isOtherProject = formData.projectId === 'OTHER';
    const hasCategory = Boolean(formData.workCategory);
    const matchingCategories = categories.filter(
        (c) => !formData.workCategory || c.workCategory === formData.workCategory
    );
    const selectedCategory = matchingCategories.find((c) => c.id === formData.taskCategoryId);
    const notesRequired = Boolean(selectedCategory?.isNotesRequired);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!formData.workCategory) {
            error('Select a billing category first.');
            return;
        }
        if (!formData.taskCategoryId) {
            error('Select a task category.');
            return;
        }
        if (!formData.projectId) {
            error('Select a project or Other.');
            return;
        }
        if (notesRequired && !formData.notes.trim()) {
            error(`Notes are required for "${selectedCategory?.name}".`);
            return;
        }
        setLoading(true);
        try {
            const start = parse(formData.startTime, 'HH:mm', new Date());
            const end = parse(formData.endTime, 'HH:mm', new Date());
            const durationMinutes = differenceInMinutes(end, start);

            if (durationMinutes <= 0) {
                error('End time must be after start time.');
                setLoading(false);
                return;
            }

            const resolvedWorkType: WorkType = isOtherProject ? 'OTHER' : formData.workType;
            if (resolvedWorkType === 'CHANGE_REQUEST' && !formData.changeRequestId) {
                error('Select a change request for change-request work.');
                setLoading(false);
                return;
            }

            const hoursLogged = Math.round((durationMinutes / 60) * 100) / 100;
            const durationMs = durationMinutes * 60 * 1000;

            await pmsService.createTimeLog({
                employeeId: formData.employeeId,
                projectId: isOtherProject ? null : formData.projectId,
                taskCategoryId: formData.taskCategoryId === 'OTHER' ? null : formData.taskCategoryId,
                workType: resolvedWorkType,
                changeRequestId: resolvedWorkType === 'CHANGE_REQUEST' ? formData.changeRequestId : null,
                workCategory: formData.workCategory,
                isBillable: formData.workCategory === 'BILLABLE',
                loggedDate: formData.date,
                startTime: `${formData.date}T${formData.startTime}:00`,
                endTime: `${formData.date}T${formData.endTime}:00`,
                hoursLogged,
                durationMs,
                notes: formData.notes,
                source: 'MANUAL',
                status: formData.status,
            });

            success('Time entry added.');
            onSuccess?.();
            onClose();
        } catch (err: unknown) {
            const msg = err instanceof Error ? err.message : 'Failed to add time entry.';
            error(msg);
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="erp-modal-backdrop" onClick={onClose}>
            <div className="erp-modal w-full max-w-lg" onClick={(e) => e.stopPropagation()}>
                <div className="flex items-center justify-between px-6 py-4 border-b border-rule">
                    <div className="flex items-center gap-2">
                        <Clock className="w-4 h-4 text-accent" />
                        <h2 className="text-base font-semibold text-ink">Manual time entry</h2>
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
                    <div>
                        <label htmlFor="admin-me-category" className="block text-xs font-medium text-ink-2 mb-1">
                            Billing category <span className="text-error">*</span>
                        </label>
                        <select
                            id="admin-me-category"
                            required
                            value={formData.workCategory}
                            onChange={(e) =>
                                setFormData({
                                    ...formData,
                                    workCategory: e.target.value as WorkCategory | '',
                                    taskCategoryId: '',
                                })
                            }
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
                                <label htmlFor="admin-me-taskcat" className="block text-xs font-medium text-ink-2 mb-1">
                                    Task category <span className="text-error">*</span>
                                </label>
                                <select
                                    id="admin-me-taskcat"
                                    required
                                    value={formData.taskCategoryId}
                                    onChange={(e) =>
                                        setFormData({ ...formData, taskCategoryId: e.target.value })
                                    }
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
                                    <label htmlFor="admin-me-emp" className="block text-xs font-medium text-ink-2 mb-1">
                                        Employee <span className="text-error">*</span>
                                    </label>
                                    <select
                                        id="admin-me-emp"
                                        required
                                        value={formData.employeeId}
                                        onChange={(e) => setFormData({ ...formData, employeeId: e.target.value })}
                                        className="erp-select"
                                    >
                                        <option value="">Select employee…</option>
                                        {employees.map((emp) => (
                                            <option key={emp.id} value={emp.id}>
                                                {emp.name}
                                            </option>
                                        ))}
                                    </select>
                                </div>

                                <div>
                                    <label htmlFor="admin-me-proj" className="block text-xs font-medium text-ink-2 mb-1">
                                        Project <span className="text-error">*</span>
                                    </label>
                                    <select
                                        id="admin-me-proj"
                                        required
                                        value={formData.projectId}
                                        onChange={(e) => {
                                            const nextPid = e.target.value;
                                            setFormData({
                                                ...formData,
                                                projectId: nextPid,
                                                workType: nextPid === 'OTHER' || !nextPid ? 'OTHER' : 'BASELINE',
                                                changeRequestId: '',
                                            });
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
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <div>
                                    <label htmlFor="admin-me-stream" className="block text-xs font-medium text-ink-2 mb-1">
                                        Work stream
                                    </label>
                                    <select
                                        id="admin-me-stream"
                                        value={formData.workType}
                                        disabled={!formData.projectId || isOtherProject}
                                        onChange={(e) =>
                                            setFormData({
                                                ...formData,
                                                workType: e.target.value as WorkType,
                                                changeRequestId: '',
                                            })
                                        }
                                        className="erp-select"
                                    >
                                        {!isOtherProject && <option value="BASELINE">Baseline</option>}
                                        {!isOtherProject && <option value="CHANGE_REQUEST">Change request</option>}
                                        <option value="OTHER">Other</option>
                                    </select>
                                </div>

                                <div>
                                    <label htmlFor="admin-me-status" className="block text-xs font-medium text-ink-2 mb-1">
                                        Initial status
                                    </label>
                                    <select
                                        id="admin-me-status"
                                        value={formData.status}
                                        onChange={(e) =>
                                            setFormData({ ...formData, status: e.target.value as TimeLogStatus })
                                        }
                                        className="erp-select"
                                    >
                                        <option value="APPROVED">Approved</option>
                                        <option value="SUBMITTED">Submitted</option>
                                        <option value="DRAFT">Draft</option>
                                    </select>
                                </div>
                            </div>

                            {!isOtherProject && formData.workType === 'CHANGE_REQUEST' && (
                                <div>
                                    <label htmlFor="admin-me-cr" className="block text-xs font-medium text-ink-2 mb-1">
                                        Change request <span className="text-error">*</span>
                                    </label>
                                    <select
                                        id="admin-me-cr"
                                        required
                                        value={formData.changeRequestId}
                                        onChange={(e) => setFormData({ ...formData, changeRequestId: e.target.value })}
                                        className="erp-select"
                                    >
                                        <option value="">Select change request…</option>
                                        {changeRequests.map((cr) => (
                                            <option key={cr.id} value={cr.id}>
                                                {cr.title}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            )}

                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                                <div>
                                    <label htmlFor="admin-me-date" className="block text-xs font-medium text-ink-2 mb-1">
                                        Date
                                    </label>
                                    <input
                                        id="admin-me-date"
                                        type="date"
                                        required
                                        value={formData.date}
                                        onChange={(e) => setFormData({ ...formData, date: e.target.value })}
                                        className="erp-input"
                                    />
                                </div>
                                <div>
                                    <label htmlFor="admin-me-start" className="block text-xs font-medium text-ink-2 mb-1">
                                        Start time
                                    </label>
                                    <input
                                        id="admin-me-start"
                                        type="time"
                                        required
                                        value={formData.startTime}
                                        onChange={(e) => setFormData({ ...formData, startTime: e.target.value })}
                                        className="erp-input"
                                    />
                                </div>
                                <div>
                                    <label htmlFor="admin-me-end" className="block text-xs font-medium text-ink-2 mb-1">
                                        End time
                                    </label>
                                    <input
                                        id="admin-me-end"
                                        type="time"
                                        required
                                        value={formData.endTime}
                                        onChange={(e) => setFormData({ ...formData, endTime: e.target.value })}
                                        className="erp-input"
                                    />
                                </div>
                            </div>

                            <div>
                                <label htmlFor="admin-me-notes" className="block text-xs font-medium text-ink-2 mb-1">
                                    Notes {notesRequired && <span className="text-error">*</span>}
                                </label>
                                <textarea
                                    id="admin-me-notes"
                                    rows={3}
                                    required={notesRequired}
                                    value={formData.notes}
                                    onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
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
                            disabled={loading || !hasCategory || !formData.taskCategoryId || !formData.projectId}
                            className="erp-btn erp-btn-primary"
                        >
                            {loading ? 'Saving…' : 'Add time entry'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
};

export default ManualEntryModal;
