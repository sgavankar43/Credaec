import React from 'react';
import { Calendar, Users, Briefcase, Search, RotateCcw } from 'lucide-react';
import type { Client, Project } from '../../../types/schema';

export interface InvoiceFilterState {
    dateRange: string;
    startDate: string;
    endDate: string;
    clientIds: string[];
    projectIds: string[];
    status: 'ALL' | 'DRAFT' | 'SENT' | 'PARTIAL' | 'PAID' | 'OVERDUE' | 'CANCELLED';
    paymentStatus: 'ALL' | 'UNPAID' | 'PARTIAL' | 'PAID';
    currency: 'ALL' | 'USD' | 'INR';
    type: 'ALL' | 'TIMESHEET' | 'FIXED';
    searchQuery: string;
}

const defaultFilters: InvoiceFilterState = {
    dateRange: 'all',
    startDate: '',
    endDate: '',
    clientIds: [],
    projectIds: [],
    status: 'ALL',
    paymentStatus: 'ALL',
    currency: 'ALL',
    type: 'ALL',
    searchQuery: '',
};

interface InvoiceFiltersProps {
    filters: InvoiceFilterState;
    clients: Client[];
    projects: Project[];
    onFilterChange: (newFilters: InvoiceFilterState) => void;
}

const InvoiceFilters: React.FC<InvoiceFiltersProps> = ({ filters, clients, projects, onFilterChange }) => {

    const handleChange = (key: keyof InvoiceFilterState, value: InvoiceFilterState[typeof key]) => {
        onFilterChange({ ...filters, [key]: value });
    };

    const handleClientChange = (clientId: string) => {
        onFilterChange({
            ...filters,
            clientIds: clientId === 'all' ? [] : [clientId],
            projectIds: [],
        });
    };

    const selectedClientId = filters.clientIds[0] || '';
    const selectableProjects = selectedClientId
        ? projects.filter(p => p.clientId === selectedClientId)
        : projects;

    return (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5 space-y-4">
            {/* Row 1: Primary Selectors */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <div className="space-y-1">
                    <label className="text-xs font-medium text-slate-500 flex items-center">
                        <Calendar className="h-3 w-3 mr-1" /> Invoice Date
                    </label>
                    <select
                        className="w-full text-sm border-slate-200 rounded-lg focus:ring-blue-500 focus:border-blue-500"
                        value={filters.dateRange}
                        onChange={(e) => handleChange('dateRange', e.target.value)}
                    >
                        <option value="all">All Time</option>
                        <option value="this_month">This Month</option>
                        <option value="last_month">Last Month</option>
                        <option value="this_quarter">This Quarter</option>
                        <option value="this_year">This Year</option>
                        <option value="custom">Custom Range</option>
                    </select>
                </div>

                <div className="space-y-1">
                    <label className="text-xs font-medium text-slate-500 flex items-center">
                        <Users className="h-3 w-3 mr-1" /> Client
                    </label>
                    <select
                        className="w-full text-sm border-slate-200 rounded-lg focus:ring-blue-500 focus:border-blue-500"
                        value={selectedClientId || 'all'}
                        onChange={(e) => handleClientChange(e.target.value)}
                    >
                        <option value="all">All Clients</option>
                        {clients.map(client => (
                            <option key={client.id} value={client.id}>
                                {client.companyName || client.name}
                            </option>
                        ))}
                    </select>
                </div>

                <div className="space-y-1">
                    <label className="text-xs font-medium text-slate-500 flex items-center">
                        <Briefcase className="h-3 w-3 mr-1" /> Project
                    </label>
                    <select
                        className="w-full text-sm border-slate-200 rounded-lg focus:ring-blue-500 focus:border-blue-500"
                        value={filters.projectIds[0] || 'all'}
                        onChange={(e) => handleChange('projectIds', e.target.value === 'all' ? [] : [e.target.value])}
                    >
                        <option value="all">All Projects</option>
                        {selectableProjects.map(project => (
                            <option key={project.id} value={project.id}>{project.name}</option>
                        ))}
                    </select>
                </div>

                <div className="space-y-1">
                    <label className="text-xs font-medium text-slate-500 flex items-center">
                        <Search className="h-3 w-3 mr-1" /> Search
                    </label>
                    <input
                        type="text"
                        placeholder="Invoice #, Client..."
                        className="w-full text-sm border-slate-200 rounded-lg focus:ring-blue-500 focus:border-blue-500"
                        value={filters.searchQuery}
                        onChange={(e) => handleChange('searchQuery', e.target.value)}
                    />
                </div>
            </div>

            {filters.dateRange === 'custom' && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-1">
                        <label className="text-xs font-medium text-slate-500">From</label>
                        <input
                            type="date"
                            className="w-full text-sm border-slate-200 rounded-lg focus:ring-blue-500 focus:border-blue-500"
                            value={filters.startDate}
                            onChange={(e) => handleChange('startDate', e.target.value)}
                        />
                    </div>
                    <div className="space-y-1">
                        <label className="text-xs font-medium text-slate-500">To</label>
                        <input
                            type="date"
                            className="w-full text-sm border-slate-200 rounded-lg focus:ring-blue-500 focus:border-blue-500"
                            value={filters.endDate}
                            onChange={(e) => handleChange('endDate', e.target.value)}
                        />
                    </div>
                </div>
            )}

            {/* Row 2: Status & Types */}
            <div className="flex flex-col md:flex-row gap-4 items-end border-t border-slate-100 pt-4">
                <div className="flex-1 grid grid-cols-2 md:grid-cols-4 gap-4">
                    <div className="space-y-1">
                        <label className="text-xs font-medium text-slate-500">Invoice Status</label>
                        <select
                            className="w-full text-sm border-slate-200 rounded-lg focus:ring-blue-500 focus:border-blue-500"
                            value={filters.status}
                            onChange={(e) => handleChange('status', e.target.value)}
                        >
                            <option value="ALL">All Status</option>
                            <option value="DRAFT">Draft</option>
                            <option value="SENT">Sent</option>
                            <option value="PARTIAL">Partially Paid</option>
                            <option value="PAID">Paid</option>
                            <option value="OVERDUE">Overdue</option>
                            <option value="CANCELLED">Cancelled</option>
                        </select>
                    </div>
                    <div className="space-y-1">
                        <label className="text-xs font-medium text-slate-500">Payment Status</label>
                        <select
                            className="w-full text-sm border-slate-200 rounded-lg focus:ring-blue-500 focus:border-blue-500"
                            value={filters.paymentStatus}
                            onChange={(e) => handleChange('paymentStatus', e.target.value)}
                        >
                            <option value="ALL">All</option>
                            <option value="UNPAID">Unpaid</option>
                            <option value="PARTIAL">Partial</option>
                            <option value="PAID">Paid</option>
                        </select>
                    </div>
                    <div className="space-y-1">
                        <label className="text-xs font-medium text-slate-500">Currency</label>
                        <select
                            className="w-full text-sm border-slate-200 rounded-lg focus:ring-blue-500 focus:border-blue-500"
                            value={filters.currency}
                            onChange={(e) => handleChange('currency', e.target.value)}
                        >
                            <option value="ALL">All</option>
                            <option value="USD">USD ($)</option>
                            <option value="INR">INR (₹)</option>
                        </select>
                    </div>
                    <div className="space-y-1">
                        <label className="text-xs font-medium text-slate-500">Type</label>
                        <select
                            className="w-full text-sm border-slate-200 rounded-lg focus:ring-blue-500 focus:border-blue-500"
                            value={filters.type}
                            onChange={(e) => handleChange('type', e.target.value)}
                        >
                            <option value="ALL">All</option>
                            <option value="TIMESHEET">Timesheet Based</option>
                            <option value="FIXED">Fixed Amount</option>
                        </select>
                    </div>
                </div>

                <button
                    onClick={() => onFilterChange(defaultFilters)}
                    className="flex items-center px-4 py-2 text-sm text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors font-medium"
                >
                    <RotateCcw className="h-4 w-4 mr-2" />
                    Reset
                </button>
            </div>
        </div>
    );
};

export default InvoiceFilters;
