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
        <div className="bg-paper border border-rule rounded-card p-5  space-y-4">

            {/* Row 1: Date & Module */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <div>
                    <label className="block text-xs font-semibold text-muted-ink mb-1">Date Range</label>
                    <select
                        className="w-full text-sm border-rule-2 rounded-lg focus:ring-accent focus:border-accent"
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
                            <label className="block text-xs font-semibold text-muted-ink mb-1">From</label>
                            <input
                                type="date"
                                className="w-full text-sm border-rule-2 rounded-lg focus:ring-accent focus:border-accent"
                                value={draft.dateFrom}
                                onChange={e => set({ dateFrom: e.target.value })}
                            />
                        </div>
                        <div>
                            <label className="block text-xs font-semibold text-muted-ink mb-1">To</label>
                            <input
                                type="date"
                                className="w-full text-sm border-rule-2 rounded-lg focus:ring-accent focus:border-accent"
                                value={draft.dateTo}
                                onChange={e => set({ dateTo: e.target.value })}
                            />
                        </div>
                    </>
                )}

                <div>
                    <label className="block text-xs font-semibold text-muted-ink mb-1">Module</label>
                    <select
                        className="w-full text-sm border-rule-2 rounded-lg focus:ring-accent focus:border-accent"
                        value={draft.module}
                        onChange={e => set({ module: e.target.value as AuditFilters['module'] })}
                    >
                        <option value="">All Modules</option>
                        {MODULES.map(m => <option key={m} value={m}>{m}</option>)}
                    </select>
                </div>

                <div>
                    <label className="block text-xs font-semibold text-muted-ink mb-1">Action Type</label>
                    <select
                        className="w-full text-sm border-rule-2 rounded-lg focus:ring-accent focus:border-accent"
                        value={draft.action}
                        onChange={e => set({ action: e.target.value as AuditFilters['action'] })}
                    >
                        <option value="">All Actions</option>
                        {ACTIONS.map(a => <option key={a} value={a}>{a.replace('_', ' ')}</option>)}
                    </select>
                </div>

                <div>
                    <label className="block text-xs font-semibold text-muted-ink mb-1">Performed By</label>
                    <input
                        type="text"
                        placeholder="Search User..."
                        className="w-full text-sm border-rule-2 rounded-lg focus:ring-accent focus:border-accent"
                        value={draft.performedBy}
                        onChange={e => set({ performedBy: e.target.value })}
                    />
                </div>
            </div>

            {/* Row 2: Search & Apply */}
            <div className="flex flex-col md:flex-row gap-4 items-end">
                <div className="flex-1">
                    <label className="block text-xs font-semibold text-muted-ink mb-1">Search Details</label>
                    <div className="relative">
                        <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                            <Search className="h-4 w-4 text-muted-ink" />
                        </div>
                        <input
                            type="text"
                            className="block w-full pl-10 text-sm border-rule-2 rounded-lg focus:ring-accent focus:border-accent"
                            placeholder="Search by ID, Notes, or Remarks..."
                            value={draft.search}
                            onChange={e => set({ search: e.target.value })}
                            onKeyDown={e => {
                                if (e.key === 'Enter') handleApply();
                            }}
                        />
                    </div>
                </div>

                <span className="text-xs text-muted-ink font-medium whitespace-nowrap pb-2">
                    Showing <span className="font-bold text-ink-2">{resultCount}</span> of {totalCount} activities
                </span>

                <div className="flex space-x-2">
                    <button
                        onClick={handleReset}
                        className="flex items-center px-4 py-2 bg-paper-2 text-ink-2 rounded-lg hover:bg-paper-3 transition-colors text-sm font-medium"
                    >
                        <RotateCcw className="h-4 w-4 mr-2" />
                        Reset
                    </button>
                    <button
                        onClick={handleApply}
                        disabled={!hasActiveFilters}
                        className="flex items-center px-6 py-2 bg-accent text-white rounded-lg hover:bg-accent-hover  transition-colors text-sm font-medium disabled:opacity-50 disabled:cursor-not-allowed"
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
