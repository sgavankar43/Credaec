import React from 'react';
import { RotateCcw, Search } from 'lucide-react';
import type { ApprovalStatus, Project, User } from '../../../types/schema';

export interface ApprovalFilterState {
    dateRange: string;
    employeeId: string;
    projectId: string;
    status: ApprovalStatus | 'ALL';
    billableType: 'ALL' | 'BILLABLE' | 'NON_BILLABLE';
    minHours: string;
    delayDays: string;
    searchQuery: string;
}

interface ApprovalFiltersProps {
    filters: ApprovalFilterState;
    onFilterChange: (next: ApprovalFilterState) => void;
    employees: User[];
    projects: Project[];
}

const DEFAULT_FILTERS: ApprovalFilterState = {
    dateRange: 'all',
    employeeId: 'all',
    projectId: 'all',
    status: 'ALL',
    billableType: 'ALL',
    minHours: '',
    delayDays: '',
    searchQuery: '',
};

const ApprovalFilters: React.FC<ApprovalFiltersProps> = ({
    filters,
    onFilterChange,
    employees,
    projects,
}) => {
    const update = <K extends keyof ApprovalFilterState>(key: K, value: ApprovalFilterState[K]) => {
        onFilterChange({ ...filters, [key]: value });
    };

    return (
        <div className="erp-panel p-4 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div>
                    <label htmlFor="ap-date" className="block text-xs font-medium text-muted-ink mb-1">
                        Date range
                    </label>
                    <select
                        id="ap-date"
                        className="erp-select"
                        value={filters.dateRange}
                        onChange={(e) => update('dateRange', e.target.value)}
                    >
                        <option value="all">All time</option>
                        <option value="this_week">This week</option>
                        <option value="last_week">Last week</option>
                        <option value="this_month">This month</option>
                        <option value="last_month">Last month</option>
                    </select>
                </div>

                <div>
                    <label htmlFor="ap-employee" className="block text-xs font-medium text-muted-ink mb-1">
                        Employee
                    </label>
                    <select
                        id="ap-employee"
                        className="erp-select"
                        value={filters.employeeId}
                        onChange={(e) => update('employeeId', e.target.value)}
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
                    <label htmlFor="ap-project" className="block text-xs font-medium text-muted-ink mb-1">
                        Project
                    </label>
                    <select
                        id="ap-project"
                        className="erp-select"
                        value={filters.projectId}
                        onChange={(e) => update('projectId', e.target.value)}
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
                    <label htmlFor="ap-search" className="block text-xs font-medium text-muted-ink mb-1">
                        Search
                    </label>
                    <div className="relative">
                        <Search className="w-3.5 h-3.5 text-muted-ink pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2" />
                        <input
                            id="ap-search"
                            type="text"
                            placeholder="Employee or project…"
                            className="erp-input pl-8"
                            value={filters.searchQuery}
                            onChange={(e) => update('searchQuery', e.target.value)}
                        />
                    </div>
                </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 pt-3 border-t border-rule items-end">
                <div>
                    <label htmlFor="ap-status" className="block text-xs font-medium text-muted-ink mb-1">
                        Status
                    </label>
                    <select
                        id="ap-status"
                        className="erp-select"
                        value={filters.status}
                        onChange={(e) => update('status', e.target.value as ApprovalStatus | 'ALL')}
                    >
                        <option value="ALL">All statuses</option>
                        <option value="SUBMITTED">Submitted</option>
                        <option value="PENDING">Pending</option>
                        <option value="APPROVED">Approved</option>
                        <option value="REJECTED">Rejected</option>
                        <option value="OVERDUE">Overdue</option>
                    </select>
                </div>

                <div>
                    <label htmlFor="ap-billable" className="block text-xs font-medium text-muted-ink mb-1">
                        Billing category
                    </label>
                    <select
                        id="ap-billable"
                        className="erp-select"
                        value={filters.billableType}
                        onChange={(e) =>
                            update('billableType', e.target.value as 'ALL' | 'BILLABLE' | 'NON_BILLABLE')
                        }
                    >
                        <option value="ALL">All categories</option>
                        <option value="BILLABLE">Billable</option>
                        <option value="NON_BILLABLE">Non-billable</option>
                    </select>
                </div>

                <div>
                    <label htmlFor="ap-min-hours" className="block text-xs font-medium text-muted-ink mb-1">
                        Min hours
                    </label>
                    <input
                        id="ap-min-hours"
                        type="number"
                        min="0"
                        step="0.5"
                        placeholder="e.g. 8"
                        className="erp-input"
                        value={filters.minHours}
                        onChange={(e) => update('minHours', e.target.value)}
                    />
                </div>

                <div>
                    <label htmlFor="ap-delay" className="block text-xs font-medium text-muted-ink mb-1">
                        Min delay (days)
                    </label>
                    <input
                        id="ap-delay"
                        type="number"
                        min="0"
                        step="1"
                        placeholder="e.g. 3"
                        className="erp-input"
                        value={filters.delayDays}
                        onChange={(e) => update('delayDays', e.target.value)}
                    />
                </div>

                <div className="flex items-center justify-end">
                    <button
                        type="button"
                        onClick={() => onFilterChange(DEFAULT_FILTERS)}
                        className="erp-btn erp-btn-secondary w-full"
                    >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Reset
                    </button>
                </div>
            </div>
        </div>
    );
};

export default ApprovalFilters;
