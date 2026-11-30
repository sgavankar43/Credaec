import React, { useState, useEffect } from 'react';
import AdminTimesheetHeader from '../../components/admin/timesheet/AdminTimesheetHeader';
import TimesheetFilters from '../../components/admin/timesheet/TimesheetFilters';
import TimesheetSummaryCards from '../../components/admin/timesheet/TimesheetSummaryCards';
import WeeklySummaryTab from '../../components/admin/timesheet/WeeklySummaryTab';
import TimeLogsTab from '../../components/admin/timesheet/TimeLogsTab';
import LiveTrackingTab from '../../components/admin/timesheet/LiveTrackingTab';
import TimesheetDetailView from '../../components/admin/timesheet/TimesheetDetailView';

import ManualEntryModal from '../../components/admin/ManualEntryModal';
import { apiClient } from '../../services/apiClient';
import { useToast } from '../../hooks/useToast';
import { resolveDateRange } from '../../utils/dateRange';
import { durationToSeconds } from '../../lib/duration';
import { format } from 'date-fns';
import type { TimeEntry } from '../../types/schema';

const AdminTimesheetsPage: React.FC = () => {
    const { success, info, error } = useToast();
    const [activeTab, setActiveTab] = useState<'weekly' | 'logs' | 'live'>('weekly');

    // Filter States
    const [dateRange, setDateRange] = useState('this_week');
    const [filterEmployeeId, setFilterEmployeeId] = useState('all');
    const [filterProjectId, setFilterProjectId] = useState('all');
    const [filterClientId, setFilterClientId] = useState('all');
    const [filterStatus, setFilterStatus] = useState('all');

    const [selectedEmployeeId, setSelectedEmployeeId] = useState<string | null>(null);
    const [isAddEntryOpen, setIsAddEntryOpen] = useState(false);
    const [refreshKey, setRefreshKey] = useState(0);
    const [entries, setEntries] = useState<TimeEntry[]>([]);

    useEffect(() => {
        apiClient.get<TimeEntry[]>('/entries').then(setEntries).catch(() => {});
    }, [refreshKey]);

    const handleViewDetail = (employeeId: string) => {
        setSelectedEmployeeId(employeeId);
    };

    const handleBackToSummary = () => {
        setSelectedEmployeeId(null);
    };

    const handleExport = () => {
        const csvContent = "data:text/csv;charset=utf-8,"
            + "ID,Date,User,Project,Category,Duration (minutes),Duration (seconds),Billable,Status\n"
            + entries.map(e => `${e.id},${e.date},${e.userId},${e.projectId},${e.categoryId},${e.durationMinutes},${durationToSeconds(e)},${e.isBillable},${e.status}`).join("\n");
        const encodedUri = encodeURI(csvContent);
        const link = document.createElement("a");
        link.setAttribute("href", encodedUri);
        link.setAttribute("download", "timesheets_export.csv");
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    };

    const handleBulkApprove = async () => {
        const pending = entries.filter(e => e.status === 'SUBMITTED');
        if (pending.length === 0) {
            info('No pending entries to approve.');
            return;
        }
        await Promise.all(pending.map(e => apiClient.put(`/entries/${e.id}`, { status: 'APPROVED' })));
        success(`Approved ${pending.length} entries.`);
        setRefreshKey(prev => prev + 1);
    };

    const handleLock = async () => {
        const { start, end } = resolveDateRange(dateRange);
        const dateFrom = format(start, 'yyyy-MM-dd');
        const dateTo = format(end, 'yyyy-MM-dd');
        try {
            const result = await apiClient.post<{ locked: number; skipped: number }>('/entries/lock', { dateFrom, dateTo });
            if (result.locked > 0) {
                success(`Locked ${result.locked} approved ${result.locked === 1 ? 'entry' : 'entries'} (${dateFrom} – ${dateTo}).`);
            } else {
                info(`No approved entries to lock for ${dateFrom} – ${dateTo}.`);
            }
            setRefreshKey(prev => prev + 1);
        } catch {
            error('Failed to lock timesheets for the selected period.');
        }
    };

    const handleAddEntry = () => {
        setIsAddEntryOpen(true);
    };

    const handleEntrySuccess = () => {
        setRefreshKey(prev => prev + 1);
    };

    return (
        <div className="p-6 max-w-[1600px] mx-auto animate-in fade-in duration-500">
            <AdminTimesheetHeader
                onExport={handleExport}
                onBulkApprove={handleBulkApprove}
                onLock={handleLock}
                onAddEntry={handleAddEntry}
            />

            <TimesheetFilters
                dateRange={dateRange}
                onDateRangeChange={setDateRange}
                employeeId={filterEmployeeId}
                onEmployeeChange={setFilterEmployeeId}
                projectId={filterProjectId}
                onProjectChange={setFilterProjectId}
                clientId={filterClientId}
                onClientChange={setFilterClientId}
                statusFilter={filterStatus}
                onStatusChange={setFilterStatus}
            />

            <TimesheetSummaryCards key={`cards-${refreshKey}`} dateRange={dateRange} />

            {/* Tabs and Content */}
            {selectedEmployeeId ? (
                <TimesheetDetailView
                    employeeId={selectedEmployeeId}
                    dateRange={dateRange}
                    onBack={handleBackToSummary}
                />
            ) : (
                <div className="bg-white rounded-xl border border-slate-200 shadow-sm min-h-[400px]">
                    <div className="border-b border-slate-200 px-6 py-4">
                        <div className="flex gap-6">
                            <button
                                onClick={() => setActiveTab('weekly')}
                                className={`text-sm font-medium pb-1 transition-colors ${activeTab === 'weekly' ? 'text-blue-600 border-b-2 border-blue-600' : 'text-slate-500 hover:text-slate-700'}`}
                            >
                                Timesheets
                            </button>
                            <button
                                onClick={() => setActiveTab('logs')}
                                className={`text-sm font-medium pb-1 transition-colors ${activeTab === 'logs' ? 'text-blue-600 border-b-2 border-blue-600' : 'text-slate-500 hover:text-slate-700'}`}
                            >
                                Time Logs
                            </button>
                            <button
                                onClick={() => setActiveTab('live')}
                                className={`text-sm font-medium pb-1 transition-colors ${activeTab === 'live' ? 'text-blue-600 border-b-2 border-blue-600' : 'text-slate-500 hover:text-slate-700'}`}
                            >
                                Live Tracking
                            </button>
                        </div>
                    </div>
                    <div className="p-0">
                        {activeTab === 'weekly' && (
                            <WeeklySummaryTab
                                key={`weekly-${refreshKey}`}
                                onViewDetail={handleViewDetail}
                                filterEmployeeId={filterEmployeeId}
                                filterProjectId={filterProjectId}
                                filterClientId={filterClientId}
                                filterStatus={filterStatus}
                                dateRange={dateRange}
                            />
                        )}
                        {activeTab === 'logs' && (
                            <TimeLogsTab
                                key={`logs-${refreshKey}`}
                                filterEmployeeId={filterEmployeeId}
                                filterProjectId={filterProjectId}
                                filterClientId={filterClientId}
                                filterStatus={filterStatus}
                                dateRange={dateRange}
                            />
                        )}
                        {activeTab === 'live' && <LiveTrackingTab key={`live-${refreshKey}`} />}
                    </div>
                </div>
            )}

            <ManualEntryModal
                isOpen={isAddEntryOpen}
                onClose={() => setIsAddEntryOpen(false)}
                onSuccess={handleEntrySuccess}
                filterEmployeeId={filterEmployeeId !== 'all' ? filterEmployeeId : undefined}
            />
        </div>
    );
};

export default AdminTimesheetsPage;
