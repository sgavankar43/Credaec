import React, { useState, useEffect } from 'react';
import { Calendar, Users, Briefcase, RotateCcw, Search } from 'lucide-react';
import { apiClient } from '../../../services/apiClient';
import type { User } from '../../../types/schema';
import { createDefaultPayrollFilters, getRecentPeriods, type PayrollFilterState } from '../../../services/payrollFilterService';

interface PayrollFiltersProps {
    filters: PayrollFilterState;
    onFilterChange: (newFilters: PayrollFilterState) => void;
}

const PayrollFilters: React.FC<PayrollFiltersProps> = ({ filters, onFilterChange }) => {
    const [departments, setDepartments] = useState<string[]>([]);
    const [projects, setProjects] = useState<{ id: string; name: string }[]>([]);

    useEffect(() => {
        Promise.all([
            apiClient.get<User[]>('/users'),
            apiClient.get<{ id: string; name: string }[]>('/projects'),
        ]).then(([users, projs]) => {
            setDepartments(Array.from(new Set(users.map(u => u.department).filter((d): d is string => !!d))).sort());
            setProjects(projs);
        }).catch(() => {});
    }, []);

    const handleChange = <K extends keyof PayrollFilterState>(key: K, value: PayrollFilterState[K]) => {
        onFilterChange({ ...filters, [key]: value });
    };

    return (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5 space-y-4 mb-6">

            {/* Row 1: Period, Search, Department, Project */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <div className="space-y-1">
                    <label className="text-xs font-medium text-slate-500 flex items-center">
                        <Calendar className="h-3 w-3 mr-1" /> Payroll Period
                    </label>
                    <select
                        className="w-full text-sm border-slate-200 rounded-lg focus:ring-blue-500 focus:border-blue-500"
                        value={filters.period}
                        onChange={(e) => handleChange('period', e.target.value)}
                    >
                        {getRecentPeriods().map(p => (
                            <option key={p} value={p}>{p}</option>
                        ))}
                    </select>
                </div>

                <div className="space-y-1">
                    <label className="text-xs font-medium text-slate-500 flex items-center">
                        <Search className="h-3 w-3 mr-1" /> Search Employee
                    </label>
                    <input
                        type="text"
                        placeholder="Name, ID..."
                        className="w-full text-sm border-slate-200 rounded-lg focus:ring-blue-500 focus:border-blue-500"
                        value={filters.searchQuery}
                        onChange={(e) => handleChange('searchQuery', e.target.value)}
                    />
                </div>

                <div className="space-y-1">
                    <label className="text-xs font-medium text-slate-500 flex items-center">
                        <Users className="h-3 w-3 mr-1" /> Department
                    </label>
                    <select
                        className="w-full text-sm border-slate-200 rounded-lg focus:ring-blue-500 focus:border-blue-500"
                        value={filters.department}
                        onChange={(e) => handleChange('department', e.target.value)}
                    >
                        <option value="all">All Departments</option>
                        {departments.map(d => (
                            <option key={d} value={d}>{d}</option>
                        ))}
                    </select>
                </div>

                <div className="space-y-1">
                    <label className="text-xs font-medium text-slate-500 flex items-center">
                        <Briefcase className="h-3 w-3 mr-1" /> Project
                    </label>
                    <select
                        className="w-full text-sm border-slate-200 rounded-lg focus:ring-blue-500 focus:border-blue-500"
                        value={filters.projectId}
                        onChange={(e) => handleChange('projectId', e.target.value)}
                    >
                        <option value="all">All Projects</option>
                        {projects.map(p => (
                            <option key={p.id} value={p.id}>{p.name}</option>
                        ))}
                    </select>
                </div>
            </div>

            {/* Row 2: Detailed Filters */}
            <div className="flex flex-col md:flex-row gap-4 items-end border-t border-slate-100 pt-4">
                <div className="flex-1 grid grid-cols-2 md:grid-cols-4 gap-4">

                    <div className="space-y-1">
                        <label className="text-xs font-medium text-slate-500">Billing Type</label>
                        <select
                            className="w-full text-sm border-slate-200 rounded-lg focus:ring-blue-500 focus:border-blue-500"
                            value={filters.billingType}
                            onChange={(e) => handleChange('billingType', e.target.value as PayrollFilterState['billingType'])}
                        >
                            <option value="ALL">All Types</option>
                            <option value="BILLABLE">Billable Only</option>
                            <option value="NON_BILLABLE">Non-Billable Only</option>
                        </select>
                    </div>

                    <div className="space-y-1">
                        <label className="text-xs font-medium text-slate-500">Payroll Status</label>
                        <select
                            className="w-full text-sm border-slate-200 rounded-lg focus:ring-blue-500 focus:border-blue-500"
                            value={filters.status}
                            onChange={(e) => handleChange('status', e.target.value as PayrollFilterState['status'])}
                        >
                            <option value="ALL">All Statuses</option>
                            <option value="DRAFT">Draft</option>
                            <option value="APPROVED">Approved</option>
                            <option value="PAID">Paid</option>
                            <option value="HOLD">On Hold</option>
                        </select>
                    </div>

                </div>

                {/* Actions */}
                <div className="flex items-center space-x-2">
                    <button
                        onClick={() => onFilterChange(createDefaultPayrollFilters())}
                        className="flex items-center px-4 py-2 text-sm text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors font-medium"
                    >
                        <RotateCcw className="h-4 w-4 mr-2" />
                        Reset
                    </button>
                </div>
            </div>
        </div>
    );
};

export default PayrollFilters;
