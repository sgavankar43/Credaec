import React from 'react';
import { Play } from 'lucide-react';
import type { Project, TaskCategory } from '../../../types/schema';

interface TimerFormProps {
    projects: Project[];
    categories: TaskCategory[];
    selectedProject: string;
    selectedCategory: string;
    notes: string;
    onProjectChange: (val: string) => void;
    onCategoryChange: (val: string) => void;
    onNotesChange: (val: string) => void;
    onStart?: () => void;
    readOnly?: boolean;
}

const TimerForm: React.FC<TimerFormProps> = ({
    projects,
    categories,
    selectedProject,
    selectedCategory,
    notes,
    onProjectChange,
    onCategoryChange,
    onNotesChange,
    onStart,
    readOnly
}) => {
    const canStart = !!selectedProject && !!selectedCategory;

    // Find selected category to check rules
    const categoryDetails = categories.find(c => c.id === selectedCategory);

    return (
        <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6">
            <h3 className="font-semibold text-slate-900 mb-4">Work Details</h3>

            <div className="grid grid-cols-1 gap-6">
                {/* Row 1: Project & Category */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div>
                        <label className="block text-sm font-medium text-slate-700 mb-1.5">
                            Project <span className="text-red-500">*</span>
                        </label>
                        <select
                            value={selectedProject}
                            onChange={(e) => onProjectChange(e.target.value)}
                            disabled={readOnly}
                            className="w-full rounded-lg border-slate-200 focus:ring-blue-500 focus:border-blue-500 disabled:bg-slate-50 disabled:text-slate-500"
                        >
                            <option value="">Select Project...</option>
                            {projects.map(p => <option key={p.id} value={p.id}>{p.name} ({p.code})</option>)}
                        </select>
                    </div>
                    <div>
                        <label className="block text-sm font-medium text-slate-700 mb-1.5">
                            Category <span className="text-red-500">*</span>
                        </label>
                        <select
                            value={selectedCategory}
                            onChange={(e) => onCategoryChange(e.target.value)}
                            disabled={readOnly}
                            className="w-full rounded-lg border-slate-200 focus:ring-blue-500 focus:border-blue-500 disabled:bg-slate-50 disabled:text-slate-500"
                        >
                            <option value="">Select Category...</option>
                            {categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                        </select>
                    </div>
                </div>

                {/* Row 2: Notes */}
                <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1.5">
                        Notes {categoryDetails?.isNotesRequired && <span className="text-red-400 text-xs font-normal ml-1">(Required)</span>}
                    </label>
                    <textarea
                        rows={3}
                        value={notes}
                        onChange={(e) => onNotesChange(e.target.value)}
                        placeholder="What are you working on?"
                        className="w-full rounded-lg border-slate-200 focus:ring-blue-500 focus:border-blue-500"
                    />
                </div>
            </div>

            {onStart && (
                <button
                    type="button"
                    onClick={() => onStart?.()}
                    disabled={!canStart}
                    className="mt-6 w-full flex items-center justify-center px-4 py-3 rounded-lg text-white font-medium transition-all active:scale-[0.99] disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed bg-blue-600 hover:bg-blue-700 shadow-sm"
                >
                    <Play className="h-4 w-4 mr-2 fill-current" />
                    Start Timer
                </button>
            )}
        </div>
    );
};

export default TimerForm;
