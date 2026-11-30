import { apiClient } from './apiClient';

export type AuditModule =
    | 'TIMESHEET'
    | 'PROJECTS'
    | 'BILLING'
    | 'PAYROLL'
    | 'SETTINGS'
    | 'SECURITY'
    | 'USERS'
    | 'SYSTEM';

export type AuditAction =
    | 'CREATE'
    | 'UPDATE'
    | 'DELETE'
    | 'APPROVE'
    | 'REJECT'
    | 'SUBMIT'
    | 'LOCK'
    | 'UNLOCK'
    | 'LOGIN'
    | 'FAILED_LOGIN'
    | 'EXPORT';

export type AuditSeverity = 'INFO' | 'WARNING' | 'CRITICAL';

export interface AuditChange {
    field: string;
    oldValue: string | number | boolean | null;
    newValue: string | number | boolean | null;
}

export interface AuditLog {
    id: string;
    timestamp: string;
    module: AuditModule;
    action: AuditAction;
    severity: AuditSeverity;
    performedBy: {
        id: string;
        name: string;
        role: string;
        email: string;
    };
    target: {
        type: string;
        id: string;
        name: string;
    };
    summary: string;
    details?: string;
    changes?: AuditChange[];
    metadata: {
        ipAddress: string;
        device: string;
        browser: string;
        location?: string;
    };
}

export interface AuditStats {
    totalActivities: number;
    criticalActions: number;
    failedAttempts: number;
    approvals: number;
    settingsChanges: number;
}

export type AuditDateRange = 'ALL' | '7D' | '30D' | 'MONTH' | 'CUSTOM';

export interface AuditFilters {
    dateRange: AuditDateRange;
    dateFrom: string;
    dateTo: string;
    module: '' | AuditModule;
    action: '' | AuditAction;
    performedBy: string;
    search: string;
}

export const EMPTY_AUDIT_FILTERS: AuditFilters = {
    dateRange: 'ALL',
    dateFrom: '',
    dateTo: '',
    module: '',
    action: '',
    performedBy: '',
    search: ''
};

export const auditService = {
    getLogs: (limit = 500): Promise<AuditLog[]> =>
        apiClient.get<AuditLog[]>(`/audit-logs?limit=${limit}`),

    computeStats: (logs: AuditLog[]): AuditStats => ({
        totalActivities: logs.length,
        criticalActions: logs.filter(l => l.severity === 'CRITICAL').length,
        failedAttempts: logs.filter(l => l.action === 'FAILED_LOGIN').length,
        approvals: logs.filter(l => l.action === 'APPROVE').length,
        settingsChanges: logs.filter(l => l.module === 'SETTINGS' || l.module === 'SECURITY').length
    }),
};
