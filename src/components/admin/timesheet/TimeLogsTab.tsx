import React, { useState, useEffect } from 'react';
import { Clock, MessageSquare } from 'lucide-react';
import { apiClient } from '../../../services/apiClient';
import { format, parseISO, isWithinInterval } from 'date-fns';
import { resolveDateRange } from '../../../utils/dateRange';
import type { TimeEntry, User, Project, TaskCategory } from '../../../types/schema';
import { formatDuration, durationToSeconds } from '../../../lib/duration';

interface TimeLogsTabProps {
    filterEmployeeId: string;
    filterProjectId: string;
    filterClientId: string;
    filterStatus: string;
    dateRange: string;
}

const TimeLogsTab: React.FC<TimeLogsTabProps> = ({
    filterEmployeeId,
    filterProjectId,
    filterClientId,
    filterStatus,
    dateRange
}) => {
    interface EnrichedLog {
        id: string;
        date: string;
        employee: string;
        project: string;
        task: string;
        duration: string;
        billable: boolean;
        status: string;
        notes: string;
    }

    const [logs, setLogs] = useState<EnrichedLog[]>([]);

    useEffect(() => {
        const loadLogs = async () => {
            let entries = await apiClient.get<TimeEntry[]>('/entries');
            const users = await apiClient.get<User[]>('/users');
            const projects = await apiClient.get<Project[]>('/projects');
            const categories = await apiClient.get<TaskCategory[]>('/categories');
            const range = resolveDateRange(dateRange);

            // Apply Filters
            if (filterEmployeeId !== 'all') entries = entries.filter(e => e.userId === filterEmployeeId);
            if (filterProjectId !== 'all') entries = entries.filter(e => e.projectId === filterProjectId);
            if (filterClientId !== 'all') {
                const clientProjects = projects.filter(p => p.clientId === filterClientId).map(p => p.id);
                entries = entries.filter(e => clientProjects.includes(e.projectId));
            }
            if (filterStatus !== 'all') entries = entries.filter(e => e.status === filterStatus);
            entries = entries.filter(e => isWithinInterval(parseISO(e.date), { start: range.start, end: range.end }));

            entries = [...entries].sort((a, b) => b.date.localeCompare(a.date));

            const enrichedLogs = entries.map(entry => {
                const user = users.find(u => u.id === entry.userId);
                const project = projects.find(p => p.id === entry.projectId);
                const category = categories.find(c => c.id === entry.categoryId);

                return {
                    id: entry.id,
                    date: format(parseISO(entry.date), 'MMM dd'),
                    employee: user ? user.name : 'Unknown User',
                    project: project ? project.name : 'Unknown Project',
                    task: category ? category.name : entry.categoryId,
                    duration: formatDuration(durationToSeconds(entry)),
                    billable: entry.isBillable,
                    status: entry.status,
                    notes: entry.description || ''
                };
            });

            setLogs(enrichedLogs);
        };
        loadLogs();
    }, [filterEmployeeId, filterProjectId, filterClientId, filterStatus, dateRange]);

    return (
        <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-slate-500 font-medium border-b border-slate-200">
                    <tr>
                        <th className="px-6 py-4">Date</th>
                        <th className="px-6 py-4">Employee</th>
                        <th className="px-6 py-4">Project / Task</th>
                        <th className="px-6 py-4">Duration</th>
                        <th className="px-6 py-4">Notes</th>
                        <th className="px-6 py-4">Status</th>
                        <th className="px-6 py-4 text-right">Actions</th>
                    </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                    {logs.length > 0 ? (
                        logs.map((log) => (
                            <tr key={log.id} className="hover:bg-slate-50 transition-colors group">
                                <td className="px-6 py-4 text-slate-500 whitespace-nowrap">{log.date}</td>
                                <td className="px-6 py-4 font-medium text-slate-900">{log.employee}</td>
                                <td className="px-6 py-4">
                                    <div className="font-medium text-slate-900">{log.project}</div>
                                    <div className="text-xs text-slate-500">{log.task}</div>
                                </td>
                                <td className="px-6 py-4 font-mono font-medium text-slate-700">{log.duration}</td>
                                <td className="px-6 py-4">
                                    <div className="flex items-center text-slate-500 group-hover:text-slate-700 cursor-pointer" title={log.notes}>
                                        <MessageSquare className="w-4 h-4 mr-1.5" />
                                        <span className="truncate max-w-[150px]">{log.notes || '-'}</span>
                                    </div>
                                </td>
                                <td className="px-6 py-4">
                                    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${log.status === 'APPROVED' ? 'bg-emerald-100 text-emerald-800' :
                                        log.status === 'SUBMITTED' ? 'bg-blue-100 text-blue-800' :
                                            log.status === 'REJECTED' ? 'bg-rose-100 text-rose-800' :
                                                'bg-gray-100 text-gray-800' // DRAFT
                                        }`}>
                                        {log.status}
                                    </span>
                                </td>
                                <td className="px-6 py-4 text-right">
                                    {log.status === 'DRAFT' && <span className="text-xs text-slate-400">Editable by employee</span>}
                                </td>
                            </tr>
                        ))
                    ) : (
                        <tr>
                            <td colSpan={7} className="px-6 py-12 text-center text-slate-400">
                                <Clock className="w-12 h-12 mx-auto mb-3 opacity-20" />
                                <p>No time logs found for this period.</p>
                            </td>
                        </tr>
                    )}
                </tbody>
            </table>
        </div>
    );
};

export default TimeLogsTab;
