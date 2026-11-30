
import React, { useState, useEffect, useMemo } from 'react';
import { Download, RefreshCw } from 'lucide-react';
import { auditService, EMPTY_AUDIT_FILTERS, type AuditLog, type AuditStats, type AuditFilters } from '../../../services/auditService';
import { downloadCsv, csvEscape } from '../../../services/reportData';
import { useToast } from '../../../hooks/useToast';
import AuditStatsCards from '../../admin/audit/AuditStats';
import AuditFilterPanel from '../../admin/audit/AuditFilterPanel';
import AuditLogTable from '../../admin/audit/AuditLogTable';
import AuditLogDrawer from '../../admin/audit/AuditLogDrawer';

const DAY_MS = 24 * 60 * 60 * 1000;

const AuditLogsSettings: React.FC = () => {
    const { success, info, error } = useToast();
    const [logs, setLogs] = useState<AuditLog[]>([]);
    const [stats, setStats] = useState<AuditStats | null>(null);
    const [selectedLogId, setSelectedLogId] = useState<string | null>(null);
    const [isRefreshing, setIsRefreshing] = useState(false);
    const [filters, setFilters] = useState<AuditFilters>(EMPTY_AUDIT_FILTERS);

    useEffect(() => {
        loadData();
    }, []);

    const loadData = async () => {
        setIsRefreshing(true);
        try {
            const data = await auditService.getLogs();
            setLogs(data);
            setStats(auditService.computeStats(data));
        } catch {
            error('Could not load audit logs from the server.');
        } finally {
            setIsRefreshing(false);
        }
    };

    const filteredLogs = useMemo(() => {
        return logs.filter(log => {
            if (filters.module && log.module !== filters.module) return false;
            if (filters.action && log.action !== filters.action) return false;

            const performedBy = filters.performedBy.trim().toLowerCase();
            if (performedBy) {
                const haystack = `${log.performedBy.name} ${log.performedBy.email}`.toLowerCase();
                if (!haystack.includes(performedBy)) return false;
            }

            const search = filters.search.trim().toLowerCase();
            if (search) {
                const haystack = `${log.id} ${log.summary} ${log.details ?? ''} ${log.target.name} ${log.target.id}`.toLowerCase();
                if (!haystack.includes(search)) return false;
            }

            const ts = new Date(log.timestamp).getTime();
            if (filters.dateRange === '7D' && ts < Date.now() - 7 * DAY_MS) return false;
            if (filters.dateRange === '30D' && ts < Date.now() - 30 * DAY_MS) return false;
            if (filters.dateRange === 'MONTH') {
                const start = new Date();
                start.setDate(1);
                start.setHours(0, 0, 0, 0);
                if (ts < start.getTime()) return false;
            }
            if (filters.dateRange === 'CUSTOM') {
                if (filters.dateFrom && ts < new Date(`${filters.dateFrom}T00:00:00`).getTime()) return false;
                if (filters.dateTo && ts > new Date(`${filters.dateTo}T23:59:59.999`).getTime()) return false;
            }
            return true;
        });
    }, [logs, filters]);

    const handleViewDetails = (id: string) => {
        setSelectedLogId(id);
    };

    const handleExport = () => {
        if (filteredLogs.length === 0) {
            info('No audit log entries match the current filters.');
            return;
        }
        const headers = ['Log ID', 'Timestamp', 'Module', 'Action', 'Severity', 'Performed By', 'Role', 'Email', 'Target Type', 'Target Name', 'Summary', 'IP Address'];
        const rows = filteredLogs.map(log => [
            log.id,
            new Date(log.timestamp).toLocaleString(),
            log.module,
            log.action,
            log.severity,
            log.performedBy.name,
            log.performedBy.role,
            log.performedBy.email,
            log.target.type,
            log.target.name,
            log.summary,
            log.metadata.ipAddress
        ]);
        const csv = [headers, ...rows].map(row => row.map(csvEscape).join(',')).join('\n');
        const dateStamp = new Date().toISOString().slice(0, 10);
        downloadCsv(`audit-logs-${dateStamp}.csv`, csv);
        success(`Exported ${filteredLogs.length} audit log entries.`);
    };

    const selectedLog = selectedLogId ? logs.find(log => log.id === selectedLogId) || null : null;

    return (
        <div className="space-y-6">

            {/* Header Actions */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                    <h2 className="text-lg font-semibold text-slate-900">System Audit Logs</h2>
                    <p className="text-sm text-slate-500">Track and monitor all critical system activities.</p>
                </div>
                <div className="flex space-x-2">
                    <button
                        onClick={loadData}
                        className={`p-2 text-slate-600 hover:bg-slate-100 rounded-lg border border-slate-200 transition-all ${isRefreshing ? 'animate-spin' : ''}`}
                        title="Refresh Logs"
                        disabled={isRefreshing}
                    >
                        <RefreshCw className="h-4 w-4" />
                    </button>
                    <button
                        onClick={handleExport}
                        className="flex items-center px-4 py-2 bg-white border border-slate-200 text-slate-600 rounded-lg hover:bg-slate-50 transition-colors text-sm font-medium"
                        title="Export filtered logs as CSV"
                    >
                        <Download className="h-4 w-4 mr-2" />
                        Export
                    </button>
                </div>
            </div>

            {/* KPI Stats */}
            {stats && <AuditStatsCards stats={stats} />}

            {/* Filters */}
            <AuditFilterPanel
                filters={filters}
                onApply={setFilters}
                onReset={() => setFilters(EMPTY_AUDIT_FILTERS)}
                resultCount={filteredLogs.length}
                totalCount={logs.length}
            />

            {/* Logs Table */}
            <AuditLogTable logs={filteredLogs} onViewIds={handleViewDetails} />

            {/* Drawer */}
            {selectedLog && (
                <AuditLogDrawer log={selectedLog} onClose={() => setSelectedLogId(null)} />
            )}
        </div>
    );
};

export default AuditLogsSettings;
