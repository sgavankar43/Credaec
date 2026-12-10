import React from 'react';
import { Eye, Copy } from 'lucide-react';
import type { AuditLog } from '../../../services/auditService';

interface AuditLogTableProps {
    logs: AuditLog[];
    onViewIds: (id: string) => void;
}

const AuditLogTable: React.FC<AuditLogTableProps> = ({ logs, onViewIds }) => {

    const getSeverityBadge = (severity: string) => {
        switch (severity) {
            case 'CRITICAL':
                return <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-error-soft text-error">Critical</span>;
            case 'WARNING':
                return <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-warning-soft text-warning">Warning</span>;
            default:
                return <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-paper-2 text-ink">Info</span>;
        }
    };

    const formatTimestamp = (isoString: string) => {
        return new Date(isoString).toLocaleString('en-US', {
            month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit'
        });
    };

    return (
        <div className="bg-paper border border-rule rounded-card overflow-hidden ">
            <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                    <thead className="bg-paper-2 text-muted-ink font-medium border-b border-rule">
                        <tr>
                            <th className="px-6 py-3 whitespace-nowrap">Date/Time</th>
                            <th className="px-6 py-3 whitespace-nowrap">Module</th>
                            <th className="px-6 py-3 whitespace-nowrap">Action</th>
                            <th className="px-6 py-3 whitespace-nowrap">Severity</th>
                            <th className="px-6 py-3 whitespace-nowrap">Performed By</th>
                            <th className="px-6 py-3 whitespace-nowrap">Target</th>
                            <th className="px-6 py-3 w-1/3">Summary</th>
                            <th className="px-6 py-3 text-right">Actions</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-rule">
                        {logs.map((log) => (
                            <tr key={log.id} className="hover:bg-paper-2 transition-colors">
                                <td className="px-6 py-3 text-ink-2 whitespace-nowrap font-mono text-xs">{formatTimestamp(log.timestamp)}</td>
                                <td className="px-6 py-3">
                                    <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-paper-2 text-ink-2">
                                        {log.module}
                                    </span>
                                </td>
                                <td className="px-6 py-3 font-medium text-ink-2">{log.action}</td>
                                <td className="px-6 py-3">
                                    {getSeverityBadge(log.severity)}
                                </td>
                                <td className="px-6 py-3">
                                    <div className="flex flex-col">
                                        <span className="text-ink font-medium">{log.performedBy.name}</span>
                                        <span className="text-xs text-muted-ink">{log.performedBy.role}</span>
                                    </div>
                                </td>
                                <td className="px-6 py-3">
                                    <div className="flex flex-col">
                                        <span className="text-ink">{log.target.type}</span>
                                        <span className="text-xs text-muted-ink font-mono">{log.target.id}</span>
                                    </div>
                                </td>
                                <td className="px-6 py-3 text-ink-2 truncate max-w-xs" title={log.summary}>{log.summary}</td>
                                <td className="px-6 py-3 text-right whitespace-nowrap">
                                    <div className="flex items-center justify-end space-x-2">
                                        <button
                                            title="Copy ID"
                                            className="p-1.5 text-muted-ink hover:text-ink-2 hover:bg-paper-2 rounded-lg transition-colors"
                                            onClick={() => navigator.clipboard.writeText(log.id)}
                                        >
                                            <Copy className="h-4 w-4" />
                                        </button>
                                        <button
                                            onClick={() => onViewIds(log.id)}
                                            className="flex items-center px-3 py-1.5 bg-paper border border-rule text-accent rounded-lg hover:bg-accent-soft hover:border-accent transition-colors text-xs font-medium "
                                        >
                                            <Eye className="h-3.5 w-3.5 mr-1.5" />
                                            Details
                                        </button>
                                    </div>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </div>
    );
};

export default AuditLogTable;
