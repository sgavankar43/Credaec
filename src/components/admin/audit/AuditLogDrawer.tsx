import React from 'react';
import { useNavigate } from 'react-router-dom';
import { X, ExternalLink, ShieldCheck, Monitor, MapPin } from 'lucide-react';
import type { AuditLog } from '../../../services/auditService';

const RECORD_ROUTES: Record<string, string> = {
    CLIENTS: '/admin/clients',
    PROJECTS: '/admin/projects',
    PAYOUTS: '/admin/audits',
    TIME_LOGS: '/admin/projects',
    SETTINGS: '/admin/settings',
    SECURITY: '/admin/settings',
    USERS: '/admin/team',
    SYSTEM: '/admin/settings',
};

interface AuditLogDrawerProps {
    log: AuditLog | null;
    onClose: () => void;
}

const AuditLogDrawer: React.FC<AuditLogDrawerProps> = ({ log, onClose }) => {
    const navigate = useNavigate();

    if (!log) return null;

    const targetRoute = RECORD_ROUTES[log.module];

    return (
        <div className="fixed inset-0 z-50 overflow-hidden flex justify-end">
            <div className="fixed inset-0 bg-[var(--color-backdrop)]" onClick={onClose} />

            <div className="relative z-10 w-full max-w-xl bg-paper h-full border-l border-rule shadow-popover flex flex-col">
                <div className="flex items-center justify-between px-6 py-4 border-b border-rule bg-paper-2">
                    <div>
                        <h2 className="text-lg font-semibold text-ink">Audit Log Details</h2>
                        <div className="flex items-center gap-2 text-xs text-muted-ink mt-1">
                            <span className="font-mono bg-paper-3 px-1.5 py-0.5 rounded text-ink-2">{log.id}</span>
                            <span className="num">{new Date(log.timestamp).toLocaleString()}</span>
                        </div>
                    </div>
                    <button
                        type="button"
                        aria-label="Close drawer"
                        onClick={onClose}
                        className="p-2 text-muted-ink hover:text-ink hover:bg-paper-3 rounded-input transition-colors"
                    >
                        <X className="h-4 w-4" />
                    </button>
                </div>

                <div className="flex-1 overflow-y-auto p-6 space-y-6">
                    <div className="grid grid-cols-2 gap-4">
                        <div className="p-3.5 erp-well border border-rule">
                            <span className="block text-xs font-medium text-muted-ink">Module &amp; action</span>
                            <div className="mt-1 flex items-center gap-1.5 text-sm">
                                <span className="font-medium text-ink">{log.module}</span>
                                <span className="text-muted-ink">/</span>
                                <span className="font-semibold text-accent">{log.action}</span>
                            </div>
                        </div>
                        <div className="p-3.5 erp-well border border-rule">
                            <span className="block text-xs font-medium text-muted-ink">Severity</span>
                            <div className={`mt-1 inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold ${
                                log.severity === 'CRITICAL' ? 'bg-error-soft text-error' :
                                    log.severity === 'WARNING' ? 'bg-warning-soft text-warning' :
                                        'bg-accent-soft text-accent'
                            }`}>
                                {log.severity === 'CRITICAL' && <ShieldCheck className="h-3.5 w-3.5 mr-1" />}
                                {log.severity}
                            </div>
                        </div>
                    </div>

                    <div>
                        <h3 className="text-sm font-semibold text-ink mb-2.5">Target Entity</h3>
                        <div className="erp-panel p-4 flex items-center justify-between gap-4">
                            <div className="min-w-0">
                                <div className="text-xs text-muted-ink font-medium">{log.target.type}</div>
                                <div className="text-base font-semibold text-ink truncate">{log.target.name}</div>
                                <div className="text-xs font-mono text-muted-ink mt-1">{log.target.id}</div>
                            </div>
                            {targetRoute && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        onClose();
                                        navigate(targetRoute);
                                    }}
                                    className="erp-btn erp-btn-secondary shrink-0"
                                    title={`Open the ${log.module} module`}
                                >
                                    <span>View Record</span>
                                    <ExternalLink className="h-3.5 w-3.5" />
                                </button>
                            )}
                        </div>
                    </div>

                    {log.changes && log.changes.length > 0 && (
                        <div>
                            <h3 className="text-sm font-semibold text-ink mb-2.5">Change Log</h3>
                            <div className="erp-panel overflow-hidden">
                                <table className="erp-table">
                                    <thead>
                                        <tr>
                                            <th className="w-1/3">Field</th>
                                            <th className="w-1/3 text-error">Old value</th>
                                            <th className="w-1/3 text-success">New value</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {log.changes.map((change, idx) => (
                                            <tr key={idx}>
                                                <td className="font-medium text-ink">{change.field}</td>
                                                <td className="text-error bg-error-soft/40 break-all">{String(change.oldValue ?? 'None')}</td>
                                                <td className="text-success bg-success-soft/40 break-all">{String(change.newValue ?? 'None')}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    )}

                    <div>
                        <h3 className="text-sm font-semibold text-ink mb-2.5">Session Details</h3>
                        <div className="erp-well border border-rule p-4 space-y-2.5">
                            <div className="flex items-center text-sm text-ink-2 gap-2.5">
                                <Monitor className="h-4 w-4 text-muted-ink shrink-0" />
                                <span className="font-medium">Device:</span>
                                <span>{log.metadata.device} ({log.metadata.browser})</span>
                            </div>
                            <div className="flex items-center text-sm text-ink-2 gap-2.5">
                                <MapPin className="h-4 w-4 text-muted-ink shrink-0" />
                                <span className="font-medium">IP address:</span>
                                <span className="font-mono bg-paper px-2 py-0.5 rounded border border-rule text-xs">{log.metadata.ipAddress}</span>
                            </div>
                        </div>
                    </div>

                    <div>
                        <h3 className="text-sm font-semibold text-ink mb-2.5">Performed By</h3>
                        <div className="flex items-center gap-3">
                            <div className="h-9 w-9 bg-accent-soft rounded-input flex items-center justify-center text-accent font-semibold text-sm shrink-0">
                                {log.performedBy.name.charAt(0)}
                            </div>
                            <div>
                                <div className="text-sm font-semibold text-ink">{log.performedBy.name}</div>
                                <div className="text-xs text-muted-ink">{log.performedBy.role} | {log.performedBy.email}</div>
                            </div>
                        </div>
                    </div>
                </div>

                <div className="px-6 py-4 border-t border-rule bg-paper-2 flex justify-end">
                    <button
                        type="button"
                        onClick={onClose}
                        className="erp-btn erp-btn-secondary"
                    >
                        Close
                    </button>
                </div>
            </div>
        </div>
    );
};

export default AuditLogDrawer;
