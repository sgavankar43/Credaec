import React, { useMemo, useState, useEffect } from 'react';
import { Briefcase, Folder } from 'lucide-react';
import { apiClient } from '../../../services/apiClient';
import { durationToSeconds, formatDuration } from '../../../lib/duration';
import type { TimeEntry, Project, TaskCategory } from '../../../types/schema';

interface ReportsBreakdownProps {
    entries: TimeEntry[];
}

const ReportsBreakdown: React.FC<ReportsBreakdownProps> = ({ entries }) => {

    const [projects, setProjects] = useState<Project[]>([]);
    const [categories, setCategories] = useState<TaskCategory[]>([]);

    useEffect(() => {
        Promise.all([
            apiClient.get<Project[]>('/projects'),
            apiClient.get<TaskCategory[]>('/categories'),
        ]).then(([p, c]) => {
            setProjects(p);
            setCategories(c);
        }).catch(() => {});
    }, []);

    // Calculate Project Breakdown
    const projectStats = useMemo(() => {
        const stats = new Map<string, number>();
        let totalSeconds = 0;

        entries.forEach(e => {
            const seconds = durationToSeconds(e);
            const project = projects.find(p => p.id === e.projectId);
            const name = project?.name || 'Unknown Project';
            stats.set(name, (stats.get(name) || 0) + seconds);
            totalSeconds += seconds;
        });

        // Convert to array and sort by duration desc
        const result = Array.from(stats.entries()).map(([name, seconds]) => ({
            name,
            seconds,
            percent: totalSeconds > 0 ? (seconds / totalSeconds) * 100 : 0
        })).sort((a, b) => b.seconds - a.seconds).slice(0, 5); // Top 5

        // Assign colors dynamically (cycle through a few)
        const colors = ['bg-blue-500', 'bg-indigo-500', 'bg-violet-500', 'bg-purple-500', 'bg-fuchsia-500'];
        return result.map((item, index) => ({
            ...item,
            color: colors[index % colors.length]
        }));
    }, [entries, projects]);

    // Calculate Category Breakdown
    const categoryStats = useMemo(() => {
        const stats = new Map<string, number>();

        entries.forEach(e => {
            const seconds = durationToSeconds(e);
            const category = categories.find(c => c.id === e.categoryId);
            const key = category?.name || e.categoryId;
            stats.set(key, (stats.get(key) || 0) + seconds);
        });

        return Array.from(stats.entries()).map(([name, seconds]) => ({
            name,
            seconds
        })).sort((a, b) => b.seconds - a.seconds);
    }, [entries, categories]);

    return (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">

            {/* Card C: Project Breakdown */}
            <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5">
                <div className="flex items-center mb-6">
                    <Briefcase className="h-4 w-4 text-slate-400 mr-2" />
                    <h3 className="font-semibold text-slate-900">Project Breakdown</h3>
                </div>
                {projectStats.length === 0 ? (
                    <p className="text-sm text-slate-500">No data available for this period.</p>
                ) : (
                    <div className="space-y-4">
                        {projectStats.map((project) => (
                            <div key={project.name}>
                                <div className="flex justify-between text-sm mb-1">
                                    <span className="font-medium text-slate-700">{project.name}</span>
                                    <span className="text-slate-500">{formatDuration(project.seconds)} ({project.percent.toFixed(0)}%)</span>
                                </div>
                                <div className="w-full bg-slate-100 rounded-full h-2">
                                    <div
                                        className={`${project.color} h-2 rounded-full`}
                                        style={{ width: `${project.percent}%` }}
                                    ></div>
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </div>

            {/* Card D: Category Breakdown */}
            <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5">
                <div className="flex items-center mb-6">
                    <Folder className="h-4 w-4 text-slate-400 mr-2" />
                    <h3 className="font-semibold text-slate-900">Category Breakdown</h3>
                </div>
                {categoryStats.length === 0 ? (
                    <p className="text-sm text-slate-500">No data available for this period.</p>
                ) : (
                    <div className="space-y-4">
                        {categoryStats.map((cat) => (
                            <div key={cat.name} className="flex items-center justify-between p-3 bg-slate-50 rounded-lg border border-slate-100">
                                <div>
                                    <div className="font-medium text-slate-900 text-sm">{cat.name}</div>
                                </div>
                                <div className="text-sm font-bold text-slate-700">{formatDuration(cat.seconds)}</div>
                            </div>
                        ))}
                    </div>
                )}
            </div>

        </div>
    );
};

export default ReportsBreakdown;
