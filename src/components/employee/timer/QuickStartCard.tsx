import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import type { WorkCategory, WorkType } from '../../../types/schema';

interface QuickStartItem {
    id: string;
    projectId: string | null;
    projectTitle: string;
    workType: WorkType;
    workCategory: WorkCategory;
    taskCategoryId: string | null;
    changeRequestId: string | null;
    label: string;
}

interface QuickStartCardProps {
    recents: QuickStartItem[];
    onQuickStart: (
        projectId: string | null,
        workType: WorkType,
        changeRequestId: string | null,
        workCategory: WorkCategory,
        taskCategoryId: string | null,
    ) => void;
}

const QuickStartCard: React.FC<QuickStartCardProps> = ({ recents, onQuickStart }) => {
    return (
        <div className="erp-panel p-5 mt-6">
            <h3 className="font-semibold text-ink mb-3 text-sm">Quick Start</h3>
            <div className="space-y-2">
                {recents.length === 0 ? (
                    <div className="text-xs text-muted-ink">No recent work streams yet.</div>
                ) : (
                    recents.map(item => (
                        <button
                            key={item.id}
                            type="button"
                            onClick={() => onQuickStart(item.projectId, item.workType, item.changeRequestId, item.workCategory, item.taskCategoryId)}
                            className="w-full flex items-center justify-between p-3 rounded-input border border-rule hover:border-accent/40 hover:bg-accent-soft/50 transition-colors group text-left"
                        >
                            <div className="min-w-0">
                                <div className="font-medium text-ink text-sm group-hover:text-accent truncate">
                                    {item.projectTitle}
                                </div>
                                <div className="text-xs text-muted-ink truncate">{item.label}</div>
                            </div>
                            <div className="h-6 w-6 rounded-input bg-paper border border-rule flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
                                <ArrowRight className="h-3 w-3 text-accent" />
                            </div>
                        </button>
                    ))
                )}
            </div>
            <Link
                to="/employee/projects"
                className="block text-center w-full mt-3 py-2 text-xs font-medium text-accent hover:bg-accent-soft rounded-input transition-colors"
            >
                View all projects
            </Link>
        </div>
    );
};

export default QuickStartCard;
