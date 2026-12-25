import React from 'react';
import { Calendar, RotateCcw } from 'lucide-react';
import { resolveDateRange } from '../../../utils/dateRange';
import type { Client, Project, User } from '../../../types/schema';

interface TimesheetFiltersProps {
    dateRange: string;
    onDateRangeChange: (range: string) => void;
    employeeId: string;
    onEmployeeChange: (id: string) => void;
    projectId: string;
    onProjectChange: (id: string) => void;
    clientId: string;
    onClientChange: (id: string) => void;
    billableFilter: string;
    onBillableChange: (val: string) => void;
    statusFilter: string;
    onStatusChange: (status: string) => void;
    employees: User[];
    projects: Project[];
    clients: Client[];
}

const STATUS_OPTIONS = [
    { key: 'DRAFT', label: 'Draft' },
    { key: 'SUBMITTED', label: 'Pending verification' },
    { key: 'APPROVED', label: 'Approved' },
    { key: 'REJECTED', label: 'Rejected' },
    { key: 'LOCKED', label: 'Locked' },
];

const TimesheetFilters: React.FC<TimesheetFiltersProps> = ({
    dateRange,
    onDateRangeChange,
    employeeId,
    onEmployeeChange,
    projectId,
    onProjectChange,
    clientId,
    onClientChange,
    billableFilter,
    onBillableChange,
    statusFilter,
    onStatusChange,
    employees,
    projects,
    clients,
}) => {
    const handleClear = () => {
        onDateRangeChange('this_week');
        onEmployeeChange('all');
        onProjectChange('all');
        onClientChange('all');
        onBillableChange('all');
        onStatusChange('all');
    };

    return (
        <div className="erp-panel p-4 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                <div>
                    <label htmlFor="ts-date-range" className="block text-xs font-medium text-muted-ink mb-1">
                        Date range
                    </label>
                    <div className="relative">
                        <Calendar className="w-3.5 h-3.5 text-muted-ink pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2" />
                        <select
                            id="ts-date-range"
                            value={dateRange}
                            onChange={(e) => onDateRangeChange(e.target.value)}
                            className="erp-select pl-8"
                        >
                            <option value="this_week">This week ({resolveDateRange('this_week').label})</option>
                            <option value="last_week">Last week ({resolveDateRange('last_week').label})</option>
                            <option value="this_month">This month ({resolveDateRange('this_month').label})</option>
                            <option value="last_month">Last month ({resolveDateRange('last_month').label})</option>
                            <option value="all">All dates</option>
                        </select>
                    </div>
                </div>

                <div>
                    <label htmlFor="ts-employee" className="block text-xs font-medium text-muted-ink mb-1">
                        Employee
                    </label>
                    <select
                        id="ts-employee"
                        value={employeeId}
                        onChange={(e) => onEmployeeChange(e.target.value)}
                        className="erp-select"
                    >
                        <option value="all">All employees</option>
                        {employees.map((emp) => (
                            <option key={emp.id} value={emp.id}>
                                {emp.name}
                            </option>
                        ))}
                    </select>
                </div>

                <div>
                    <label htmlFor="ts-project" className="block text-xs font-medium text-muted-ink mb-1">
                        Project
                    </label>
                    <select
                        id="ts-project"
                        value={projectId}
                        onChange={(e) => onProjectChange(e.target.value)}
                        className="erp-select"
                    >
                        <option value="all">All projects</option>
                        {projects.map((p) => (
                            <option key={p.id} value={p.id}>
                                {p.projectCode}: {p.title}
                            </option>
                        ))}
                        <option value="OTHER">Other</option>
                    </select>
                </div>

                <div>
                    <label htmlFor="ts-client" className="block text-xs font-medium text-muted-ink mb-1">
                        Client
                    </label>
                    <select
                        id="ts-client"
                        value={clientId}
                        onChange={(e) => onClientChange(e.target.value)}
                        className="erp-select"
                    >
                        <option value="all">All clients</option>
                        {clients.map((c) => (
                            <option key={c.id} value={c.id}>
                                {c.clientName}
                            </option>
                        ))}
                    </select>
                </div>

                <div>
                    <label htmlFor="ts-billable" className="block text-xs font-medium text-muted-ink mb-1">
                        Billing category
                    </label>
                    <select
                        id="ts-billable"
                        value={billableFilter}
                        onChange={(e) => onBillableChange(e.target.value)}
                        className="erp-select"
                    >
                        <option value="all">All categories</option>
                        <option value="BILLABLE">Billable</option>
                        <option value="NON_BILLABLE">Non-billable</option>
                    </select>
                </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-rule">
                <span className="text-xs font-medium text-muted-ink mr-1">Status:</span>
                <button
                    type="button"
                    onClick={() => onStatusChange('all')}
                    className={`erp-chip transition-colors ${
                        statusFilter === 'all' ? 'erp-chip-accent' : 'erp-chip-neutral hover:bg-paper-3'
                    }`}
                >
                    All
                </button>
                {STATUS_OPTIONS.map((opt) => (
                    <button
                        key={opt.key}
                        type="button"
                        onClick={() => onStatusChange(statusFilter === opt.key ? 'all' : opt.key)}
                        className={`erp-chip transition-colors ${
                            statusFilter === opt.key ? 'erp-chip-accent' : 'erp-chip-neutral hover:bg-paper-3'
                        }`}
                    >
                        {opt.label}
                    </button>
                ))}

                <button
                    type="button"
                    onClick={handleClear}
                    className="ml-auto inline-flex items-center gap-1 text-xs font-medium text-muted-ink hover:text-ink transition-colors"
                >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Reset filters
                </button>
            </div>
        </div>
    );
};

export default TimesheetFilters;
