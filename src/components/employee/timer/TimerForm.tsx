import React from 'react';
import { Play } from 'lucide-react';
import type {
    EmployeeProjectSummary,
    EmployeeProjectWorkspace,
    TaskCategory,
    WorkCategory,
    WorkType,
} from '../../../types/schema';

interface TimerFormProps {
    projects: EmployeeProjectSummary[];
    workspace: EmployeeProjectWorkspace | null;
    categories: TaskCategory[];
    workCategory: WorkCategory | '';
    selectedTaskCategoryId: string;
    selectedProject: string;
    workType: WorkType;
    selectedChangeRequestId: string;
    notes: string;
    onWorkCategoryChange: (val: WorkCategory | '') => void;
    onTaskCategoryChange: (val: string) => void;
    onProjectChange: (val: string) => void;
    onWorkTypeChange: (val: WorkType) => void;
    onChangeRequestChange: (val: string) => void;
    onNotesChange: (val: string) => void;
    onStart?: () => void;
    readOnly?: boolean;
}

const TimerForm: React.FC<TimerFormProps> = ({
    projects,
    workspace,
    categories,
    workCategory,
    selectedTaskCategoryId,
    selectedProject,
    workType,
    selectedChangeRequestId,
    notes,
    onWorkCategoryChange,
    onTaskCategoryChange,
    onProjectChange,
    onWorkTypeChange,
    onChangeRequestChange,
    onNotesChange,
    onStart,
    readOnly,
}) => {
    const crList = workspace?.crAssignments || [];
    const hasCore = Boolean(workspace?.coreAssignment);
    const isOtherProject = selectedProject === 'OTHER';
    const isOtherCategory = selectedTaskCategoryId === 'OTHER';

    const billableCategories = categories.filter((c) => c.workCategory === 'BILLABLE');
    const nonBillableCategories = categories.filter((c) => c.workCategory === 'NON_BILLABLE');
    const selectedCategory = categories.find((c) => c.id === selectedTaskCategoryId);
    const notesRequired = Boolean(selectedCategory?.isNotesRequired);
    const effectiveWorkCategory = selectedCategory ? selectedCategory.workCategory : workCategory;
    const hasBilling = Boolean(effectiveWorkCategory);

    const canStart =
        Boolean(selectedTaskCategoryId) &&
        hasBilling &&
        Boolean(selectedProject) &&
        (workType === 'CHANGE_REQUEST' ? Boolean(selectedChangeRequestId) : true) &&
        (!notesRequired || notes.trim().length > 0);

    return (
        <div className="erp-panel p-6">
            <h3 className="text-base font-semibold text-ink mb-4">Work details</h3>

            <div className="grid grid-cols-1 gap-5">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                    <div>
                        <label htmlFor="tf-task-category" className="block text-sm font-medium text-ink-2 mb-1.5">
                            Task category <span className="text-error">*</span>
                        </label>
                        <select
                            id="tf-task-category"
                            value={selectedTaskCategoryId}
                            onChange={(e) => onTaskCategoryChange(e.target.value)}
                            disabled={readOnly}
                            className="erp-select w-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-50 disabled:cursor-not-allowed"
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
                        <label htmlFor="tf-work-category" className="block text-sm font-medium text-ink-2 mb-1.5">
                            Billing category <span className="text-error">*</span>
                        </label>
                        <select
                            id="tf-work-category"
                            value={effectiveWorkCategory}
                            onChange={(e) => onWorkCategoryChange(e.target.value as WorkCategory | '')}
                            disabled={readOnly || Boolean(selectedCategory)}
                            className="erp-select w-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-60 disabled:cursor-not-allowed"
                        >
                            <option value="">{isOtherCategory ? 'Select billing category…' : 'Set by task category'}</option>
                            <option value="BILLABLE">Billable</option>
                            <option value="NON_BILLABLE">Non-billable</option>
                        </select>
                        {selectedCategory && (
                            <p className="text-xs text-muted-ink mt-1">
                                Managed by admin category settings.
                            </p>
                        )}
                    </div>
                </div>

                {Boolean(selectedTaskCategoryId) && (
                    <>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                            <div>
                                <label htmlFor="tf-project" className="block text-sm font-medium text-ink-2 mb-1.5">
                                    Assigned project <span className="text-error">*</span>
                                </label>
                                <select
                                    id="tf-project"
                                    value={selectedProject}
                                    onChange={(e) => onProjectChange(e.target.value)}
                                    disabled={readOnly}
                                    className="erp-select w-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-50 disabled:cursor-not-allowed"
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
                                <label htmlFor="tf-work-type" className="block text-sm font-medium text-ink-2 mb-1.5">
                                    Work stream <span className="text-error">*</span>
                                </label>
                                <select
                                    id="tf-work-type"
                                    value={workType}
                                    onChange={(e) => onWorkTypeChange(e.target.value as WorkType)}
                                    disabled={readOnly || !selectedProject || isOtherProject}
                                    className="erp-select w-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-50 disabled:cursor-not-allowed"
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
                                <label htmlFor="tf-cr" className="block text-sm font-medium text-ink-2 mb-1.5">
                                    Assigned change request <span className="text-error">*</span>
                                </label>
                                <select
                                    id="tf-cr"
                                    value={selectedChangeRequestId}
                                    onChange={(e) => onChangeRequestChange(e.target.value)}
                                    disabled={readOnly}
                                    className="erp-select w-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-50 disabled:cursor-not-allowed"
                                >
                                    {crList.map((cr) => (
                                        <option key={cr.changeRequestId} value={cr.changeRequestId}>
                                            {cr.title}
                                        </option>
                                    ))}
                                </select>
                            </div>
                        )}

                        <div>
                            <label htmlFor="tf-notes" className="block text-sm font-medium text-ink-2 mb-1.5">
                                Notes {notesRequired && <span className="text-error">*</span>}
                            </label>
                            <textarea
                                id="tf-notes"
                                rows={3}
                                required={notesRequired}
                                value={notes}
                                onChange={(e) => onNotesChange(e.target.value)}
                                placeholder={
                                    notesRequired
                                        ? 'Notes are required for this task category…'
                                        : 'Add task notes or details…'
                                }
                                className="erp-input w-full py-2 min-h-[84px] resize-y focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                            />
                        </div>
                    </>
                )}
            </div>

            {onStart && Boolean(selectedTaskCategoryId) && (
                <button
                    type="button"
                    onClick={() => onStart()}
                    disabled={!canStart}
                    className="erp-btn erp-btn-primary mt-6 w-full min-h-[40px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-1 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                    <Play className="h-4 w-4 fill-current" />
                    <span>Start timer</span>
                </button>
            )}
        </div>
    );
};

export default TimerForm;
