import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle, Download, Lock, Plus } from 'lucide-react';
import { format } from 'date-fns';
import { apiClient } from '../../services/apiClient';
import { pmsService } from '../../services/pmsService';
import { useToast } from '../../hooks/useToast';
import { resolveDateRange } from '../../utils/dateRange';
import type { Client, Project, TimeLog, User } from '../../types/schema';
import TimesheetFilters from '../../components/admin/timesheet/TimesheetFilters';
import TimesheetSummaryCards from '../../components/admin/timesheet/TimesheetSummaryCards';
import WeeklySummaryTab from '../../components/admin/timesheet/WeeklySummaryTab';
import TimeLogsTab from '../../components/admin/timesheet/TimeLogsTab';
import LiveTrackingTab from '../../components/admin/timesheet/LiveTrackingTab';
import TimesheetDetailView from '../../components/admin/timesheet/TimesheetDetailView';
import ManualEntryModal from '../../components/admin/timesheet/ManualEntryModal';

const TimesheetsPage: React.FC = () => {
    const { success, info, error } = useToast();
    const [activeTab, setActiveTab] = useState<'weekly' | 'logs' | 'live'>('weekly');
    const [dateRange, setDateRange] = useState('this_week');
    const [filterEmployeeId, setFilterEmployeeId] = useState('all');
    const [filterProjectId, setFilterProjectId] = useState('all');
    const [filterClientId, setFilterClientId] = useState('all');
    const [filterBillable, setFilterBillable] = useState('all');
    const [filterStatus, setFilterStatus] = useState('all');

    const [selectedEmployeeId, setSelectedEmployeeId] = useState<string | null>(null);
    const [isAddModalOpen, setIsAddModalOpen] = useState(false);

    const [logs, setLogs] = useState<TimeLog[]>([]);
    const [employees, setEmployees] = useState<User[]>([]);
    const [projects, setProjects] = useState<Project[]>([]);
    const [clients, setClients] = useState<Client[]>([]);

    const loadData = useCallback(async () => {
        try {
            const [timeLogs, users, projList, clientList] = await Promise.all([
                pmsService.listTimeLogs(),
                apiClient.get<User[]>('/users'),
                pmsService.listAdminProjects(),
                pmsService.listClients(),
            ]);
            setLogs(Array.isArray(timeLogs) ? timeLogs : []);
            setEmployees(users.filter((u) => u.role === 'EMPLOYEE').sort((a, b) => a.name.localeCompare(b.name)));
            setProjects(Array.isArray(projList) ? projList : []);
            setClients(Array.isArray(clientList) ? clientList : []);
        } catch {
            error('Failed to load timesheet data.');
        }
    }, [error]);

    useEffect(() => {
        loadData();
    }, [loadData]);

    const handleExport = () => {
        if (logs.length === 0) {
            info('No time logs to export.');
            return;
        }
        const header = [
            'ID',
            'Date',
            'Employee',
            'Project',
            'Client',
            'Task Category',
            'Work Stream',
            'Billing Category',
            'Billable',
            'Source',
            'Hours',
            'Status',
            'Notes',
        ];
        const rows = logs.map((e) => [
            e.id,
            e.loggedDate,
            e.employeeName || e.employeeId,
            e.projectTitle || 'Other',
            e.clientName || '',
            e.taskCategoryName || 'Other',
            e.workType,
            e.workCategory,
            e.isBillable ? 'Yes' : 'No',
            e.source,
            e.hoursLogged.toFixed(2),
            e.status,
            e.notes || '',
        ]);
        const csv = [header, ...rows]
            .map((r) => r.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
            .join('\n');
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `timesheets-${format(new Date(), 'yyyy-MM-dd')}.csv`;
        link.click();
        URL.revokeObjectURL(url);
        success(`Exported ${logs.length} time logs.`);
    };

    const handleBulkApprove = async () => {
        const pendingIds = logs.filter((e) => e.status === 'SUBMITTED').map((e) => e.id);
        if (pendingIds.length === 0) {
            info('No pending entries to approve.');
            return;
        }
        try {
            const res = await pmsService.bulkUpdateTimeLogStatus(pendingIds, 'APPROVED');
            success(`Approved ${res.updated} pending entr${res.updated === 1 ? 'y' : 'ies'}.`);
            loadData();
        } catch {
            error('Bulk approval failed.');
        }
    };

    const handleLockPeriod = async () => {
        const { start, end } = resolveDateRange(dateRange === 'all' ? 'this_week' : dateRange);
        const dateFrom = format(start, 'yyyy-MM-dd');
        const dateTo = format(end, 'yyyy-MM-dd');
        try {
            const res = await pmsService.lockTimeLogs(dateFrom, dateTo);
            if (res.locked > 0) {
                success(`Locked ${res.locked} approved entr${res.locked === 1 ? 'y' : 'ies'} (${dateFrom} – ${dateTo}).`);
            } else {
                info(`No approved entries to lock for ${dateFrom} – ${dateTo}.`);
            }
            loadData();
        } catch {
            error('Failed to lock timesheets.');
        }
    };

    return (
        <div className="erp-page">
            <div className="erp-page-header">
                <div>
                    <h1 className="erp-page-title">Time Tracker &amp; Timesheets</h1>
                    <p className="erp-page-subtitle">
                        Monitor billable client work and non-billable internal hours across the team.
                    </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    <button type="button" onClick={handleExport} className="erp-btn erp-btn-secondary">
                        <Download className="w-4 h-4" />
                        Export CSV
                    </button>
                    <button type="button" onClick={handleBulkApprove} className="erp-btn erp-btn-secondary">
                        <CheckCircle className="w-4 h-4 text-success" />
                        Bulk approve
                    </button>
                    <button type="button" onClick={handleLockPeriod} className="erp-btn erp-btn-secondary">
                        <Lock className="w-4 h-4 text-signal-ink" />
                        Lock period
                    </button>
                    <button type="button" onClick={() => setIsAddModalOpen(true)} className="erp-btn erp-btn-primary">
                        <Plus className="w-4 h-4" />
                        Add time entry
                    </button>
                </div>
            </div>

            <TimesheetFilters
                dateRange={dateRange}
                onDateRangeChange={setDateRange}
                employeeId={filterEmployeeId}
                onEmployeeChange={setFilterEmployeeId}
                projectId={filterProjectId}
                onProjectChange={setFilterProjectId}
                clientId={filterClientId}
                onClientChange={setFilterClientId}
                billableFilter={filterBillable}
                onBillableChange={setFilterBillable}
                statusFilter={filterStatus}
                onStatusChange={setFilterStatus}
                employees={employees}
                projects={projects}
                clients={clients}
            />

            <TimesheetSummaryCards logs={logs} dateRange={dateRange} />

            {selectedEmployeeId ? (
                <TimesheetDetailView
                    employeeId={selectedEmployeeId}
                    employees={employees}
                    logs={logs}
                    dateRange={dateRange}
                    onBack={() => setSelectedEmployeeId(null)}
                    onRefresh={loadData}
                />
            ) : (
                <div className="erp-panel overflow-hidden">
                    <div className="border-b border-rule px-5 flex items-center gap-6">
                        {(
                            [
                                { id: 'weekly', label: 'Timesheets' },
                                { id: 'logs', label: 'Time logs' },
                                { id: 'live', label: 'Live tracking' },
                            ] as const
                        ).map((tab) => (
                            <button
                                key={tab.id}
                                type="button"
                                onClick={() => setActiveTab(tab.id)}
                                className={`py-3 text-sm font-medium border-b-2 transition-colors ${
                                    activeTab === tab.id
                                        ? 'border-accent text-accent'
                                        : 'border-transparent text-muted-ink hover:text-ink'
                                }`}
                            >
                                {tab.label}
                            </button>
                        ))}
                    </div>

                    {activeTab === 'weekly' && (
                        <WeeklySummaryTab
                            logs={logs}
                            employees={employees}
                            filterEmployeeId={filterEmployeeId}
                            filterProjectId={filterProjectId}
                            filterClientId={filterClientId}
                            filterBillable={filterBillable}
                            filterStatus={filterStatus}
                            dateRange={dateRange}
                            onViewDetail={setSelectedEmployeeId}
                            onRefresh={loadData}
                        />
                    )}

                    {activeTab === 'logs' && (
                        <TimeLogsTab
                            logs={logs}
                            filterEmployeeId={filterEmployeeId}
                            filterProjectId={filterProjectId}
                            filterClientId={filterClientId}
                            filterBillable={filterBillable}
                            filterStatus={filterStatus}
                            dateRange={dateRange}
                            onRefresh={loadData}
                        />
                    )}

                    {activeTab === 'live' && <LiveTrackingTab />}
                </div>
            )}

            <ManualEntryModal
                isOpen={isAddModalOpen}
                onClose={() => setIsAddModalOpen(false)}
                onSuccess={loadData}
                defaultEmployeeId={filterEmployeeId !== 'all' ? filterEmployeeId : undefined}
            />
        </div>
    );
};

export default TimesheetsPage;
