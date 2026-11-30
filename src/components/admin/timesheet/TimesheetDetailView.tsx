import React, { useState, useEffect } from 'react';
import { ArrowLeft, CheckCircle, Download, Printer, Clock } from 'lucide-react';
import { apiClient } from '../../../services/apiClient';
import { resolveDateRange } from '../../../utils/dateRange';
import { format, isWithinInterval, parseISO } from 'date-fns';
import { useToast } from '../../../hooks/useToast';
import type { User, Project, TaskCategory, TimeEntry } from '../../../types/schema';
import { formatDuration, durationToSeconds } from '../../../lib/duration';

interface TimesheetDetailViewProps {
    employeeId: string;
    dateRange: string;
    onBack: () => void;
}

const TimesheetDetailView: React.FC<TimesheetDetailViewProps> = ({ employeeId, dateRange, onBack }) => {
    const { success, info } = useToast();
    const [user, setUser] = useState<User | undefined>(undefined);
    const [projects, setProjects] = useState<Project[]>([]);
    const [categories, setCategories] = useState<TaskCategory[]>([]);
    const [entries, setEntries] = useState<TimeEntry[]>([]);

    const range = resolveDateRange(dateRange);

    const loadData = async () => {
        try {
            const [users, projs, cats, allEntries] = await Promise.all([
                apiClient.get<User[]>('/users'),
                apiClient.get<Project[]>('/projects'),
                apiClient.get<TaskCategory[]>('/categories'),
                apiClient.get<TimeEntry[]>(`/entries?userId=${employeeId}`),
            ]);
            setUser(users.find(u => u.id === employeeId));
            setProjects(projs);
            setCategories(cats);
            setEntries(
                allEntries
                    .filter(e => isWithinInterval(parseISO(e.date), { start: range.start, end: range.end }))
                    .sort((a, b) => a.date.localeCompare(b.date))
            );
        } catch (err) {
            console.error('Failed to load timesheet detail:', err);
        }
    };

    useEffect(() => {
        loadData();
    }, [employeeId, dateRange]);

    const totalSeconds = entries.reduce((sum, e) => sum + durationToSeconds(e), 0);
    const billableSeconds = entries.filter(e => e.isBillable).reduce((sum, e) => sum + durationToSeconds(e), 0);
    const nonBillableSeconds = totalSeconds - billableSeconds;

    let status = 'NO_ENTRIES';
    if (entries.length > 0) {
        if (entries.some(e => e.status === 'REJECTED')) status = 'REJECTED';
        else if (entries.every(e => e.status === 'APPROVED' || e.status === 'LOCKED')) status = 'APPROVED';
        else if (entries.some(e => e.status === 'SUBMITTED')) status = 'SUBMITTED';
        else if (entries.every(e => e.status === 'LOCKED')) status = 'LOCKED';
        else status = 'DRAFT';
    }

    const openEntries = entries.filter(e => e.status !== 'APPROVED' && e.status !== 'LOCKED');

    const daysMap = new Map<string, typeof entries>();
    entries.forEach(e => {
        const list = daysMap.get(e.date) || [];
        list.push(e);
        daysMap.set(e.date, list);
    });
    const dailyBreakdown = [...daysMap.entries()].map(([date, dayEntries]) => ({
        date,
        seconds: dayEntries.reduce((sum, e) => sum + durationToSeconds(e), 0),
        entries: dayEntries,
    }));

    const handleApproveWeek = async () => {
        if (openEntries.length === 0) {
            info('No open entries to approve for this period.');
            return;
        }
        await Promise.all(openEntries.map(e => apiClient.put(`/entries/${e.id}`, { status: 'APPROVED' })));
        await loadData();
        success(`Approved ${openEntries.length} ${openEntries.length === 1 ? 'entry' : 'entries'} for ${user?.name || 'this employee'}.`);
    };

    const handleDownload = () => {
        const rows = [
            ['ID', 'Date', 'Employee', 'Project', 'Category', 'Duration (seconds)', 'Billable', 'Status', 'Notes'],
            ...entries.map(e => {
                const project = projects.find(p => p.id === e.projectId);
                const category = categories.find(c => c.id === e.categoryId);
                const notes = (e.description || '').replace(/"/g, '""');
                return [
                    e.id,
                    e.date,
                    user?.name || employeeId,
                    project?.name || e.projectId,
                    category?.name || e.categoryId,
                    String(durationToSeconds(e)),
                    e.isBillable ? 'Yes' : 'No',
                    e.status,
                    `"${notes}"`
                ];
            })
        ];
        const csv = rows.map(r => r.join(',')).join('\n');
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `timesheet_${(user?.name || employeeId).replace(/\s+/g, '_')}_${range.label.replace(/[^\w]+/g, '_')}.csv`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
        if (entries.length > 0) {
            success(`Exported ${entries.length} ${entries.length === 1 ? 'entry' : 'entries'} to CSV.`);
        }
    };

    const getStatusBadge = (s: string) => {
        switch (s) {
            case 'APPROVED':
                return <span className="px-3 py-1 rounded-full text-xs font-medium bg-emerald-100 text-emerald-800">Approved</span>;
            case 'LOCKED':
                return <span className="px-3 py-1 rounded-full text-xs font-medium bg-slate-100 text-slate-800">Locked</span>;
            case 'SUBMITTED':
                return <span className="px-3 py-1 rounded-full text-xs font-medium bg-blue-100 text-blue-800">Submitted</span>;
            case 'REJECTED':
                return <span className="px-3 py-1 rounded-full text-xs font-medium bg-rose-100 text-rose-800">Rejected</span>;
            case 'NO_ENTRIES':
                return <span className="px-3 py-1 rounded-full text-xs font-medium bg-gray-100 text-gray-600">No Entries</span>;
            default:
                return <span className="px-3 py-1 rounded-full text-xs font-medium bg-gray-100 text-gray-800">Draft</span>;
        }
    };

    const getEntryStatusBadge = (s: string) => {
        switch (s) {
            case 'APPROVED':
                return <span className="text-[10px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-100 px-1.5 py-0.5 rounded-full">APPROVED</span>;
            case 'LOCKED':
                return <span className="text-[10px] font-semibold text-slate-600 bg-slate-100 border border-slate-200 px-1.5 py-0.5 rounded-full">LOCKED</span>;
            case 'SUBMITTED':
                return <span className="text-[10px] font-semibold text-blue-700 bg-blue-50 border border-blue-100 px-1.5 py-0.5 rounded-full">SUBMITTED</span>;
            case 'REJECTED':
                return <span className="text-[10px] font-semibold text-rose-700 bg-rose-50 border border-rose-100 px-1.5 py-0.5 rounded-full">REJECTED</span>;
            default:
                return <span className="text-[10px] font-semibold text-slate-600 bg-slate-50 border border-slate-200 px-1.5 py-0.5 rounded-full">DRAFT</span>;
        }
    };

    return (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm animate-in fade-in slide-in-from-right-4 duration-300">
            {/* Header */}
            <div className="border-b border-slate-200 p-6 flex items-center justify-between">
                <div className="flex items-center gap-4">
                    <button
                        onClick={onBack}
                        className="p-2 hover:bg-slate-100 rounded-full text-slate-500 transition-colors"
                        title="Back to summary"
                    >
                        <ArrowLeft className="w-5 h-5" />
                    </button>
                    <div className="h-11 w-11 rounded-full bg-blue-600 flex items-center justify-center text-white text-sm font-bold">
                        {user?.avatarInitials || '??'}
                    </div>
                    <div>
                        <h2 className="text-xl font-bold text-slate-900">{user?.name || 'Unknown Employee'}</h2>
                        <p className="text-sm text-slate-500">
                            {user?.department ? `${user.department} • ` : ''}{range.label}
                        </p>
                    </div>
                    {getStatusBadge(status)}
                </div>
                <div className="flex items-center gap-2">
                    <button
                        onClick={handleApproveWeek}
                        disabled={openEntries.length === 0}
                        className="flex items-center gap-2 px-4 py-2 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 disabled:opacity-40 disabled:cursor-not-allowed text-sm font-medium shadow-sm transition-colors"
                        title={openEntries.length > 0 ? `Approve ${openEntries.length} open ${openEntries.length === 1 ? 'entry' : 'entries'}` : 'Nothing to approve'}
                    >
                        <CheckCircle className="w-4 h-4" /> Approve Week
                    </button>
                    <button
                        onClick={() => window.print()}
                        disabled={entries.length === 0}
                        className="p-2 text-slate-500 hover:text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed"
                        title="Print timesheet"
                    >
                        <Printer className="w-4 h-4" />
                    </button>
                    <button
                        onClick={handleDownload}
                        disabled={entries.length === 0}
                        className="p-2 text-slate-500 hover:text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed"
                        title="Download CSV"
                    >
                        <Download className="w-4 h-4" />
                    </button>
                </div>
            </div>

            {/* Stats Bar */}
            <div className="grid grid-cols-3 divide-x divide-slate-100 border-b border-slate-200 bg-slate-50/50">
                <div className="p-4 text-center">
                    <div className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1">Total Hours</div>
                    <div className="text-xl font-bold text-slate-900">{formatDuration(totalSeconds)}</div>
                </div>
                <div className="p-4 text-center">
                    <div className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1">Billable</div>
                    <div className="text-xl font-bold text-emerald-600">{formatDuration(billableSeconds)}</div>
                </div>
                <div className="p-4 text-center">
                    <div className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1">Non-Billable</div>
                    <div className="text-xl font-bold text-slate-600">{formatDuration(nonBillableSeconds)}</div>
                </div>
            </div>

            {/* Daily Breakdown */}
            <div className="p-6">
                <h3 className="text-sm font-bold text-slate-900 mb-4">
                    Daily Breakdown ({entries.length} {entries.length === 1 ? 'entry' : 'entries'})
                </h3>
                {dailyBreakdown.length > 0 ? (
                    <div className="space-y-4">
                        {dailyBreakdown.map(day => (
                            <div key={day.date} className="border border-slate-200 rounded-lg overflow-hidden">
                                <div className="bg-slate-50 px-4 py-2 flex justify-between items-center border-b border-slate-200">
                                    <span className="font-medium text-slate-700 text-sm">{format(parseISO(day.date), 'EEEE, MMM d, yyyy')}</span>
                                    <span className="text-sm font-bold text-slate-900">{formatDuration(day.seconds)}</span>
                                </div>
                                <div className="divide-y divide-slate-100">
                                    {day.entries.map(entry => {
                                        const project = projects.find(p => p.id === entry.projectId);
                                        const category = categories.find(c => c.id === entry.categoryId);
                                        return (
                                            <div key={entry.id} className="p-4 hover:bg-slate-50/50 transition-colors flex justify-between items-start text-sm">
                                                <div className="flex-1">
                                                    <div className="font-medium text-slate-900">{project?.name || 'Unknown Project'}</div>
                                                    <div className="text-slate-500 text-xs mt-0.5">{category?.name || 'Uncategorized'}</div>
                                                    {entry.description && (
                                                        <div className="mt-2 text-slate-600 italic">"{entry.description}"</div>
                                                    )}
                                                    <div className="mt-2">
                                                        {getEntryStatusBadge(entry.status)}
                                                    </div>
                                                </div>
                                                <div className="text-right pl-4">
                                                    <div className="font-mono font-medium text-slate-700">{formatDuration(durationToSeconds(entry))}</div>
                                                    <div className={`text-xs mt-1 ${entry.isBillable ? 'text-emerald-600' : 'text-slate-500'} flex items-center justify-end gap-1`}>
                                                        {entry.isBillable ? (
                                                            <>
                                                                <CheckCircle className="w-3 h-3" /> Billable
                                                            </>
                                                        ) : (
                                                            'Non-Billable'
                                                        )}
                                                    </div>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>
                        ))}
                    </div>
                ) : (
                    <div className="flex flex-col items-center justify-center py-12 text-slate-400">
                        <Clock className="w-12 h-12 mb-3 opacity-20" />
                        <p>No time entries recorded for {range.label}.</p>
                    </div>
                )}
            </div>
        </div>
    );
};

export default TimesheetDetailView;
