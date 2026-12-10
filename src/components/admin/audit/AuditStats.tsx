import React from 'react';
import type { AuditStats } from '../../../services/auditService';

interface AuditStatsProps {
    stats: AuditStats;
}

const AuditStatsComponent: React.FC<AuditStatsProps> = ({ stats }) => {
    return (
        <section aria-label="Audit metrics" className="erp-panel overflow-hidden grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 divide-y lg:divide-y-0 divide-x divide-rule">
            <div className="p-4 flex flex-col gap-1">
                <span className="text-xs font-medium text-muted-ink">Total activities</span>
                <span className="text-2xl font-semibold text-ink num">{stats.totalActivities}</span>
            </div>

            <div className="p-4 flex flex-col gap-1">
                <span className="text-xs font-medium text-muted-ink">Critical actions</span>
                <span className={`text-2xl font-semibold num ${stats.criticalActions > 0 ? 'text-error' : 'text-ink'}`}>
                    {stats.criticalActions}
                </span>
            </div>

            <div className="p-4 flex flex-col gap-1">
                <span className="text-xs font-medium text-muted-ink">Failed attempts</span>
                <span className={`text-2xl font-semibold num ${stats.failedAttempts > 0 ? 'text-warning' : 'text-ink'}`}>
                    {stats.failedAttempts}
                </span>
            </div>

            <div className="p-4 flex flex-col gap-1">
                <span className="text-xs font-medium text-muted-ink">Approvals</span>
                <span className="text-2xl font-semibold text-success num">{stats.approvals}</span>
            </div>

            <div className="p-4 flex flex-col gap-1">
                <span className="text-xs font-medium text-muted-ink">Settings updated</span>
                <span className="text-2xl font-semibold text-accent num">{stats.settingsChanges}</span>
            </div>
        </section>
    );
};

export default AuditStatsComponent;
