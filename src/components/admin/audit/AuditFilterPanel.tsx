import React, { useEffect, useState } from 'react';
import { Search, Filter, RotateCcw } from 'lucide-react';
import { EMPTY_AUDIT_FILTERS, type AuditModule, type AuditAction, type AuditFilters, type AuditDateRange } from '../../../services/auditService';

const MODULES: AuditModule[] = ['TIMESHEET', 'PROJECTS', 'BILLING', 'PAYROLL', 'SETTINGS', 'SECURITY', 'USERS', 'SYSTEM'];
const ACTIONS: AuditAction[] = ['CREATE', 'UPDATE', 'DELETE', 'APPROVE', 'REJECT', 'SUBMIT', 'LOCK', 'UNLOCK', 'LOGIN', 'FAILED_LOGIN', 'EXPORT'];

interface AuditFilterPanelProps {
    filters: AuditFilters;
    onApply: (filters: AuditFilters) => void;
    onReset: () => void;
    resultCount: number;
    totalCount: number;
}

const AuditFilterPanel: React.FC<AuditFilterPanelProps> = ({ filters, onApply, onReset, resultCount, totalCount }) => {
    const [draft, setDraft] = useState<AuditFilters>(filters);

    useEffect(() => {
        setDraft(filters);
    }, [filters]);

    const set = (patch: Partial<AuditFilters>) => setDraft(prev => ({ ...prev, ...patch }));

    const handleApply = () => onApply(draft);

    const handleReset = () => {
        setDraft(EMPTY_AUDIT_FILTERS);
        onReset();
    };

    const hasActiveFilters =
        draft.dateRange !== 'ALL' ||
        draft.module !== '' ||
        draft.action !== '' ||
        draft.performedBy.trim() !== '' ||
        draft.search.trim() !== '';

    return (
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-4">

            {/* Row 1: Date & Module */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <div>
                    <label className="block text-xs font-semibold text-slate-500 mb-1">Date Range</label>
                    <select
                        className="w-full text-sm border-slate-300 rounded-lg focus:ring-blue-500 focus:border-blue-500"
                        value={draft.dateRange}
                        onChange={e => set({ dateRange: e.target.value as AuditDateRange })}
                    >
                        <option value="ALL">All Time</option>
                        <option value="7D">Last 7 Days</option>
                        <option value="30D">Last 30 Days</option>
                        <option value="MONTH">This Month</option>
                        <option value="CUSTOM">Custom Range</option>
                    </select>
                </div>

                {draft.dateRange === 'CUSTOM' && (
                    <>
                        <div>
                            <label className="block text-xs font-semibold text-slate-500 mb-1">From</label>
                            <input
                                type="date"
                                className="w-full text-sm border-slate-300 rounded-lg focus:ring-blue-500 focus:border-blue-500"
                                value={draft.dateFrom}
                                onChange={e => set({ dateFrom: e.target.value })}
                            />
                        </div>
                        <div>
                            <label className="block text-xs font-semibold text-slate-500 mb-1">To</label>
                            <input
                                type="date"
                                className="w-full text-sm border-slate-300 rounded-lg focus:ring-blue-500 focus:border-blue-500"
                                value={draft.dateTo}
                                onChange={e => set({ dateTo: e.target.value })}
                            />
                        </div>
                    </>
                )}

                <div>
                    <label className="block text-xs font-semibold text-slate-500 mb-1">Module</label>
                    <select
                        className="w-full text-sm border-slate-300 rounded-lg focus:ring-blue-500 focus:border-blue-500"
                        value={draft.module}
                        onChange={e => set({ module: e.target.value as AuditFilters['module'] })}
                    >
                        <option value="">All Modules</option>
                        {MODULES.map(m => <option key={m} value={m}>{m}</option>)}
                    </select>
                </div>

                <div>
                    <label className="block text-xs font-semibold text-slate-500 mb-1">Action Type</label>
                    <select
                        className="w-full text-sm border-slate-300 rounded-lg focus:ring-blue-500 focus:border-blue-500"
                        value={draft.action}
                        onChange={e => set({ action: e.target.value as AuditFilters['action'] })}
                    >
                        <option value="">All Actions</option>
                        {ACTIONS.map(a => <option key={a} value={a}>{a.replace('_', ' ')}</option>)}
                    </select>
                </div>

                <div>
                    <label className="block text-xs font-semibold text-slate-500 mb-1">Performed By</label>
                    <input
                        type="text"
                        placeholder="Search User..."
                        className="w-full text-sm border-slate-300 rounded-lg focus:ring-blue-500 focus:border-blue-500"
                        value={draft.performedBy}
                        onChange={e => set({ performedBy: e.target.value })}
                    />
                </div>
            </div>

            {/* Row 2: Search & Apply */}
            <div className="flex flex-col md:flex-row gap-4 items-end">
                <div className="flex-1">
                    <label className="block text-xs font-semibold text-slate-500 mb-1">Search Details</label>
                    <div className="relative">
                        <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                            <Search className="h-4 w-4 text-slate-400" />
                        </div>
                        <input
                            type="text"
                            className="block w-full pl-10 text-sm border-slate-300 rounded-lg focus:ring-blue-500 focus:border-blue-500"
                            placeholder="Search by ID, Notes, or Remarks..."
                            value={draft.search}
                            onChange={e => set({ search: e.target.value })}
                            onKeyDown={e => {
                                if (e.key === 'Enter') handleApply();
                            }}
                        />
                    </div>
                </div>

                <span className="text-xs text-slate-500 font-medium whitespace-nowrap pb-2">
                    Showing <span className="font-bold text-slate-700">{resultCount}</span> of {totalCount} activities
                </span>

                <div className="flex space-x-2">
                    <button
                        onClick={handleReset}
                        className="flex items-center px-4 py-2 bg-slate-100 text-slate-600 rounded-lg hover:bg-slate-200 transition-colors text-sm font-medium"
                    >
                        <RotateCcw className="h-4 w-4 mr-2" />
                        Reset
                    </button>
                    <button
                        onClick={handleApply}
                        disabled={!hasActiveFilters}
                        className="flex items-center px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 shadow-sm transition-colors text-sm font-medium disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                        <Filter className="h-4 w-4 mr-2" />
                        Apply Filters
                    </button>
                </div>
            </div>
        </div>
    );
};

export default AuditFilterPanel;
