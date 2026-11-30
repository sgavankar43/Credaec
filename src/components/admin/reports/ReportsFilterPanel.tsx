import React, { useState, useEffect } from 'react';
import { Calendar, Filter, Search, X } from 'lucide-react';
import { apiClient } from '../../../services/apiClient';
import { DEFAULT_REPORT_FILTERS } from '../../../services/reportData';
import type { ReportsFilters } from '../../../services/reportData';
import type { Client, Project, User, TaskCategory } from '../../../types/schema';

interface ReportsFilterPanelProps {
    filters: ReportsFilters;
    onFilterChange: (filters: ReportsFilters) => void;
}

const ReportsFilterPanel: React.FC<ReportsFilterPanelProps> = ({ filters, onFilterChange }) => {

    const [clients, setClients] = useState<Client[]>([]);
    const [projects, setProjects] = useState<Project[]>([]);
    const [employees, setEmployees] = useState<User[]>([]);
    const [categories, setCategories] = useState<TaskCategory[]>([]);

    useEffect(() => {
        Promise.all([
            apiClient.get<Client[]>('/clients'),
            apiClient.get<Project[]>('/projects'),
            apiClient.get<User[]>('/users'),
            apiClient.get<TaskCategory[]>('/categories'),
        ]).then(([c, p, u, cat]) => {
            setClients(c);
            setProjects(p);
            setEmployees([...u].sort((a, b) => a.name.localeCompare(b.name)));
            setCategories(cat);
        }).catch(() => {});
    }, []);

    // Helper to update a single filter
    const updateFilter = <K extends keyof ReportsFilters>(key: K, value: ReportsFilters[K]) => {
        onFilterChange({ ...filters, [key]: value });
    };

    const isCustom = filters.dateRange === 'custom';

    return (
        <div className="space-y-4">
            <div className="flex flex-col lg:flex-row gap-4">

                {/* Row 1: Date & Primary Filters */}
                <div className="flex-1 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">

                    {/* Date Range */}
                    <div className="bg-white border border-slate-200 rounded-lg p-1 flex items-center shadow-sm">
                        <div className="p-2 bg-slate-50 rounded border border-slate-100 mr-2">
                            <Calendar className="h-4 w-4 text-slate-500" />
                        </div>
                        <select
                            className="bg-transparent border-none text-sm font-medium text-slate-700 w-full focus:ring-0 cursor-pointer"
                            value={filters.dateRange}
                            onChange={(e) => updateFilter('dateRange', e.target.value)}
                        >
                            <option value="today">Today</option>
                            <option value="this-week">This Week</option>
                            <option value="last-week">Last Week</option>
                            <option value="this-month">This Month</option>
                            <option value="last-month">Last Month</option>
                            <option value="custom">Custom Range</option>
                        </select>
                    </div>

                    {/* Client Filter */}
                    <div className="relative">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                        <select
                            className="w-full pl-9 pr-8 py-2.5 bg-white border border-slate-200 rounded-lg text-sm text-slate-700 shadow-sm focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 appearance-none cursor-pointer"
                            value={filters.clientId}
                            onChange={(e) => updateFilter('clientId', e.target.value)}
                        >
                            <option value="">All Clients</option>
                            {clients.map(c => (
                                <option key={c.id} value={c.id}>{c.name}</option>
                            ))}
                        </select>
                        <div className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none">
                            <Filter className="h-3 w-3 text-slate-300" />
                        </div>
                    </div>

                    {/* Project Filter */}
                    <div className="relative">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                        <select
                            className="w-full pl-9 pr-8 py-2.5 bg-white border border-slate-200 rounded-lg text-sm text-slate-700 shadow-sm focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 appearance-none cursor-pointer"
                            value={filters.projectId}
                            onChange={(e) => updateFilter('projectId', e.target.value)}
                        >
                            <option value="">All Projects</option>
                            {projects.map(p => (
                                <option key={p.id} value={p.id}>{p.name}</option>
                            ))}
                        </select>
                        <div className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none">
                            <Filter className="h-3 w-3 text-slate-300" />
                        </div>
                    </div>

                    {/* Employee Filter */}
                    <div className="relative">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                        <select
                            className="w-full pl-9 pr-8 py-2.5 bg-white border border-slate-200 rounded-lg text-sm text-slate-700 shadow-sm focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 appearance-none cursor-pointer"
                            value={filters.employeeId}
                            onChange={(e) => updateFilter('employeeId', e.target.value)}
                        >
                            <option value="">All Employees</option>
                            {employees.map(u => (
                                <option key={u.id} value={u.id}>{u.name}</option>
                            ))}
                        </select>
                        <div className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none">
                            <Filter className="h-3 w-3 text-slate-300" />
                        </div>
                    </div>
                </div>

                {/* Actions */}
                <div className="flex items-center gap-2">
                    <button
                        onClick={() => onFilterChange(DEFAULT_REPORT_FILTERS)}
                        className="px-4 py-2 bg-white border border-slate-200 text-slate-600 text-sm font-medium rounded-lg hover:bg-slate-50 shadow-sm transition-colors whitespace-nowrap flex items-center"
                    >
                        <X className="h-4 w-4 mr-2" />
                        Reset
                    </button>
                </div>
            </div>

            {/* Custom date inputs */}
            {isCustom && (
                <div className="flex flex-wrap items-center gap-3 text-sm">
                    <span className="text-slate-500 font-medium">Custom Range:</span>
                    <input
                        type="date"
                        value={filters.startDate}
                        max={filters.endDate || undefined}
                        onChange={(e) => updateFilter('startDate', e.target.value)}
                        className="px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm text-slate-700 shadow-sm focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                    />
                    <span className="text-slate-400">to</span>
                    <input
                        type="date"
                        value={filters.endDate}
                        min={filters.startDate || undefined}
                        onChange={(e) => updateFilter('endDate', e.target.value)}
                        className="px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm text-slate-700 shadow-sm focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                    />
                </div>
            )}

            {/* Row 2: Secondary Filters */}
            <div className="flex flex-wrap gap-2 items-center text-sm">
                <span className="text-slate-500 font-medium mr-1">Quick Filters:</span>

                <label className={(
                    'inline-flex items-center px-3 py-1.5 rounded-full border bg-white cursor-pointer select-none transition-colors ' +
                    (filters.billableOnly ? 'border-blue-300 bg-blue-50 text-blue-700' : 'border-slate-200 text-slate-600 hover:border-slate-300')
                )}>
                    <input
                        type="checkbox"
                        className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 mr-2 h-4 w-4"
                        checked={filters.billableOnly}
                        onChange={(e) => updateFilter('billableOnly', e.target.checked)}
                    />
                    Billable
                </label>

                <label className={(
                    'inline-flex items-center px-3 py-1.5 rounded-full border bg-white cursor-pointer select-none transition-colors ' +
                    (filters.nonBillableOnly ? 'border-blue-300 bg-blue-50 text-blue-700' : 'border-slate-200 text-slate-600 hover:border-slate-300')
                )}>
                    <input
                        type="checkbox"
                        className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 mr-2 h-4 w-4"
                        checked={filters.nonBillableOnly}
                        onChange={(e) => updateFilter('nonBillableOnly', e.target.checked)}
                    />
                    Non-Billable
                </label>

                <div className="h-6 w-px bg-slate-200 mx-2" />

                <span className="text-slate-500 font-medium mr-1">Category:</span>
                <select
                    className="bg-white border border-slate-200 text-slate-700 text-sm rounded-lg focus:ring-blue-500 focus:border-blue-500 block p-1.5 cursor-pointer"
                    value={filters.categoryId}
                    onChange={(e) => updateFilter('categoryId', e.target.value)}
                >
                    <option value="">All Categories</option>
                    {categories.map(c => (
                        <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                </select>

                <div className="h-6 w-px bg-slate-200 mx-2" />

                <span className="text-slate-500 font-medium mr-1">Status:</span>
                <select
                    className="bg-white border border-slate-200 text-slate-700 text-sm rounded-lg focus:ring-blue-500 focus:border-blue-500 block p-1.5 cursor-pointer"
                    value={filters.status}
                    onChange={(e) => updateFilter('status', e.target.value)}
                >
                    <option value="all">All Statuses</option>
                    <option value="approved">Approved</option>
                    <option value="submitted">Submitted</option>
                    <option value="rejected">Rejected</option>
                    <option value="locked">Locked</option>
                    <option value="draft">Draft</option>
                </select>
            </div>
        </div>
    );
};

export default ReportsFilterPanel;
