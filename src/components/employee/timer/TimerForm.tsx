import React from 'react';
import { Play } from 'lucide-react';
import type { EmployeeProjectSummary, EmployeeProjectWorkspace, WorkType } from '../../../types/schema';

interface TimerFormProps {
    projects: EmployeeProjectSummary[];
    workspace: EmployeeProjectWorkspace | null;
    selectedProject: string;
    workType: WorkType;
    selectedChangeRequestId: string;
    notes: string;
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
    selectedProject,
    workType,
    selectedChangeRequestId,
    notes,
    onProjectChange,
    onWorkTypeChange,
    onChangeRequestChange,
    onNotesChange,
    onStart,
    readOnly,
}) => {
    const crList = workspace?.crAssignments || [];
    const hasCore = Boolean(workspace?.coreAssignment);
    const canStart =
        Boolean(selectedProject) &&
        (workType === 'BASELINE' ? hasCore : Boolean(selectedChangeRequestId));

    return (
        <div className="erp-panel p-6">
            <h3 className="text-base font-semibold text-ink mb-4">Work Details</h3>

            <div className="grid grid-cols-1 gap-5">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                    <div>
                        <label htmlFor="tf-project" className="block text-sm font-medium text-ink-2 mb-1.5">
                            Assigned Project <span className="text-error">*</span>
                        </label>
                        <select
                            id="tf-project"
                            value={selectedProject}
                            onChange={e => onProjectChange(e.target.value)}
                            disabled={readOnly}
                            className="erp-select w-full"
                        >
                            <option value="">Select project…</option>
                            {projects.map(p => (
                                <option key={p.id} value={p.id}>
                                    {p.projectCode}: {p.title}
                                </option>
                            ))}
                        </select>
                    </div>

                    <div>
                        <label htmlFor="tf-work-type" className="block text-sm font-medium text-ink-2 mb-1.5">
                            Work Stream <span className="text-error">*</span>
                        </label>
                        <select
                            id="tf-work-type"
                            value={workType}
                            onChange={e => onWorkTypeChange(e.target.value as WorkType)}
                            disabled={readOnly || !selectedProject}
                            className="erp-select w-full"
                        >
                            {hasCore && <option value="BASELINE">BASELINE (Core Project)</option>}
                            {crList.length > 0 && <option value="CHANGE_REQUEST">CHANGE_REQUEST (Scope Addition)</option>}
                            {!hasCore && crList.length === 0 && (
                                <option value="BASELINE">Select project first…</option>
                            )}
                        </select>
                    </div>
                </div>

                {workType === 'CHANGE_REQUEST' && crList.length > 0 && (
                    <div>
                        <label htmlFor="tf-cr" className="block text-sm font-medium text-ink-2 mb-1.5">
                            Assigned Change Request <span className="text-error">*</span>
                        </label>
                        <select
                            id="tf-cr"
                            value={selectedChangeRequestId}
                            onChange={e => onChangeRequestChange(e.target.value)}
                            disabled={readOnly}
                            className="erp-select w-full"
                        >
                            {crList.map(cr => (
                                <option key={cr.changeRequestId} value={cr.changeRequestId}>
                                    {cr.title}
                                </option>
                            ))}
                        </select>
                    </div>
                )}

                <div>
                    <label htmlFor="tf-notes" className="block text-sm font-medium text-ink-2 mb-1.5">
                        Notes
                    </label>
                    <textarea
                        id="tf-notes"
                        rows={3}
                        value={notes}
                        onChange={e => onNotesChange(e.target.value)}
                        placeholder="Drawing sheet, revision, or task summary..."
                        className="erp-input w-full py-2 min-h-[84px] resize-y"
                    />
                </div>
            </div>

            {onStart && (
                <button
                    type="button"
                    onClick={() => onStart()}
                    disabled={!canStart}
                    className="erp-btn erp-btn-primary mt-6 w-full min-h-[40px]"
                >
                    <Play className="h-4 w-4 fill-current" />
                    <span>Start Timer</span>
                </button>
            )}
        </div>
    );
};

export default TimerForm;
