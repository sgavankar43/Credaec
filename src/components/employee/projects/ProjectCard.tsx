import React from 'react';
import { Calendar, GitPullRequest, MoreHorizontal, Play, User } from 'lucide-react';
import { cn } from '../../../lib/utils';
import { formatCurrency } from '../../../lib/currency';
import type { EmployeeProjectSummary } from '../../../types/schema';

interface ProjectCardProps {
    project: EmployeeProjectSummary;
    onStartTimer: (projectId: string) => void;
    onViewDetails: (projectId: string) => void;
}

const statusLabel: Record<string, string> = {
    ACTIVE: 'Active',
    ON_HOLD: 'On hold',
    COMPLETED: 'Completed',
};

const ProjectCard: React.FC<ProjectCardProps> = ({ project, onStartTimer, onViewDetails }) => {
    const totalHours = Number(project.baseHoursLogged || 0) + Number(project.crHoursLogged || 0);
    const allocatedHours = Number(project.allocatedHours || 0);
    const progressPct = allocatedHours > 0 ? Math.min(Math.round((project.baseHoursLogged / allocatedHours) * 100), 100) : 0;

    return (
        <div className="erp-panel flex flex-col h-full overflow-hidden">
            <div className="p-5 border-b border-rule">
                <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2 mb-1.5">
                            <span className="text-xs font-mono font-medium text-ink-2 bg-paper-2 border border-rule px-1.5 py-0.5 rounded">
                                {project.projectCode}
                            </span>
                            <span
                                className={cn(
                                    'text-xs font-medium px-2 py-0.5 rounded',
                                    project.status === 'ACTIVE'
                                        ? 'bg-success-soft text-success'
                                        : 'bg-paper-3 text-ink-2',
                                )}
                            >
                                {statusLabel[project.status] || project.status}
                            </span>
                        </div>
                        <button
                            type="button"
                            onClick={() => onViewDetails(project.id)}
                            className="font-semibold text-ink text-base leading-snug truncate hover:text-accent transition-colors text-left block w-full"
                        >
                            {project.title}
                        </button>
                        <div className="text-sm text-muted-ink mt-0.5 truncate">{project.clientName}</div>
                    </div>

                    <button
                        type="button"
                        aria-label={`Open ${project.title}`}
                        onClick={() => onViewDetails(project.id)}
                        className="text-muted-ink hover:text-ink p-1 rounded-input transition-colors"
                    >
                        <MoreHorizontal className="h-4 w-4" />
                    </button>
                </div>
            </div>

            <div className="p-5 flex-1 flex flex-col gap-4">
                <div className="space-y-1.5 text-xs text-muted-ink">
                    <div className="flex items-center gap-2">
                        <User className="h-3.5 w-3.5 shrink-0" />
                        <span>
                            Role: <strong className="text-ink-2 font-medium">{project.assignedRole}</strong>
                        </span>
                    </div>
                    <div className="flex items-center gap-2">
                        <Calendar className="h-3.5 w-3.5 shrink-0" />
                        <span>
                            Target End: <strong className="text-ink-2 font-medium num">{project.endDate || 'Ongoing'}</strong>
                        </span>
                    </div>
                    {project.crAssignedCount > 0 && (
                        <div className="flex items-center gap-2 text-warning">
                            <GitPullRequest className="h-3.5 w-3.5 shrink-0" />
                            <span>{project.crAssignedCount} assigned Change Request(s)</span>
                        </div>
                    )}
                </div>

                <div className="erp-well p-3.5 border border-rule space-y-2">
                    <div className="flex justify-between items-baseline">
                        <span className="text-xs font-medium text-muted-ink">Logged Hours</span>
                        <span className="text-sm font-semibold text-ink num">{totalHours.toFixed(2)} h</span>
                    </div>
                    <div className="w-full bg-paper-3 rounded-full h-1.5 overflow-hidden">
                        <div className="bg-accent h-1.5 rounded-full" style={{ width: `${progressPct}%` }} />
                    </div>
                    <div className="flex justify-between items-center text-[11px] text-muted-ink num">
                        <span>
                            {allocatedHours > 0 ? `${project.baseHoursLogged.toFixed(1)} / ${allocatedHours}h base` : 'Variable / CR scope'}
                        </span>
                        <span className="text-success font-semibold">
                            {formatCurrency(project.totalCompensation, 'INR', 0)}
                        </span>
                    </div>
                </div>

                <div className="mt-auto pt-2 flex items-center gap-2">
                    <button
                        type="button"
                        onClick={() => onViewDetails(project.id)}
                        className="erp-btn erp-btn-secondary flex-1 text-xs"
                    >
                        Workspace
                    </button>
                    <button
                        type="button"
                        onClick={() => onStartTimer(project.id)}
                        className="erp-btn erp-btn-primary text-xs"
                    >
                        <Play className="w-3.5 h-3.5" />
                        Timer
                    </button>
                </div>
            </div>
        </div>
    );
};

export default ProjectCard;
