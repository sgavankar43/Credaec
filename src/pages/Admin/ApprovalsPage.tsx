import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Bell, CheckCircle, Download, RefreshCw, XCircle } from 'lucide-react';
import { apiClient } from '../../services/apiClient';
import { pmsService } from '../../services/pmsService';
import { useToast } from '../../hooks/useToast';
import { useRefreshOnFocus } from '../../hooks/useRefreshOnFocus';
import type { ApprovalRequest, ApprovalStatus, Project, User } from '../../types/schema';
import ApprovalKPICards from '../../components/admin/approvals/ApprovalKPICards';
import ApprovalFilters, {
    type ApprovalFilterState,
} from '../../components/admin/approvals/ApprovalFilters';

const DEFAULT_APPROVAL_FILTERS: ApprovalFilterState = {
    dateRange: 'all',
    employeeId: 'all',
    projectId: 'all',
    status: 'ALL',
    billableType: 'ALL',
    minHours: '',
    delayDays: '',
    searchQuery: '',
};
import ApprovalTable from '../../components/admin/approvals/ApprovalTable';
import TimesheetReviewDrawer from '../../components/admin/approvals/TimesheetReviewDrawer';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';

const ApprovalsPage: React.FC = () => {
    const { success, error, info } = useToast();
    const [approvals, setApprovals] = useState<ApprovalRequest[]>([]);
    const [employees, setEmployees] = useState<User[]>([]);
    const [projects, setProjects] = useState<Project[]>([]);
    const [selectedIds, setSelectedIds] = useState<string[]>([]);
    const [selectedApproval, setSelectedApproval] = useState<ApprovalRequest | null>(null);
    const [isDrawerOpen, setIsDrawerOpen] = useState(false);
    const [pendingBulkAction, setPendingBulkAction] = useState<'approve' | 'reject' | null>(null);
    const [filters, setFilters] = useState<ApprovalFilterState>(DEFAULT_APPROVAL_FILTERS);

    const refreshData = useCallback(async () => {
        try {
            const list = await pmsService.listApprovals();
            setApprovals(Array.isArray(list) ? list : []);
        } catch {
            error('Failed to load timesheet approvals.');
        }
    }, [error]);

    useEffect(() => {
        refreshData();
    }, [refreshData]);

    useEffect(() => {
        Promise.all([
            apiClient.get<User[]>('/users'),
            pmsService.listAdminProjects(),
        ])
            .then(([users, projList]) => {
                setEmployees(
                    users.filter((u) => u.role === 'EMPLOYEE').sort((a, b) => a.name.localeCompare(b.name))
                );
                setProjects(Array.isArray(projList) ? projList : []);
            })
            .catch(() => {});
    }, []);

    useRefreshOnFocus(refreshData);

    const filteredApprovals = useMemo(() => {
        const isoLocal = (d: Date) =>
            `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        const startOfWeek = (date: Date) => {
            const d = new Date(date);
            const offset = (d.getDay() + 6) % 7;
            d.setDate(d.getDate() - offset);
            d.setHours(0, 0, 0, 0);
            return d;
        };

        const now = new Date();
        const thisWeekStart = startOfWeek(now);
        const lastWeekStart = new Date(thisWeekStart);
        lastWeekStart.setDate(lastWeekStart.getDate() - 7);
        const thisMonthStart = new Date(now.getFullYear(), now.getMonth(), 1);
        const nextMonthStart = new Date(now.getFullYear(), now.getMonth() + 1, 1);
        const lastMonthStart = new Date(now.getFullYear(), now.getMonth() - 1, 1);

        let result = [...approvals];

        if (filters.status !== 'ALL') {
            result = result.filter((a) => a.status === filters.status);
        }
        if (filters.employeeId !== 'all') {
            result = result.filter((a) => a.employeeId === filters.employeeId);
        }
        if (filters.projectId !== 'all') {
            result = result.filter((a) => a.projectIds.includes(filters.projectId));
        }
        if (filters.billableType === 'BILLABLE') {
            result = result.filter((a) => a.billableHours > 0);
        } else if (filters.billableType === 'NON_BILLABLE') {
            result = result.filter((a) => a.nonBillableHours > 0);
        }
        if (filters.minHours) {
            const min = Number(filters.minHours);
            if (Number.isFinite(min)) result = result.filter((a) => a.totalHours >= min);
        }
        if (filters.delayDays) {
            const days = Number(filters.delayDays);
            if (Number.isFinite(days)) {
                result = result.filter((a) => {
                    if (!a.submittedAt) return false;
                    const age = (Date.now() - new Date(a.submittedAt).getTime()) / (24 * 60 * 60 * 1000);
                    return age >= days;
                });
            }
        }
        if (filters.dateRange !== 'all') {
            result = result.filter((a) => {
                if (!a.weekStartDate) return true;
                const week = new Date(`${a.weekStartDate}T00:00:00`);
                if (filters.dateRange === 'this_week') return a.weekStartDate === isoLocal(thisWeekStart);
                if (filters.dateRange === 'last_week') return a.weekStartDate === isoLocal(lastWeekStart);
                if (filters.dateRange === 'this_month') return week >= thisMonthStart && week < nextMonthStart;
                if (filters.dateRange === 'last_month') return week >= lastMonthStart && week < thisMonthStart;
                return true;
            });
        }
        if (filters.searchQuery.trim()) {
            const q = filters.searchQuery.trim().toLowerCase();
            result = result.filter(
                (a) =>
                    a.employeeName.toLowerCase().includes(q) ||
                    (a.employeeCode || '').toLowerCase().includes(q) ||
                    a.projects.some((p) => p.toLowerCase().includes(q))
            );
        }

        return result;
    }, [approvals, filters]);

    const handleApprove = async (id: string, entryIds?: string[]) => {
        try {
            const updated = await pmsService.updateApprovalStatus(id, { status: 'APPROVED', entryIds });
            await refreshData();
            if (selectedApproval?.id === id) {
                if (entryIds && entryIds.length > 0 && updated) {
                    setSelectedApproval(updated);
                } else {
                    setIsDrawerOpen(false);
                }
            }
            setSelectedIds((prev) => prev.filter((sid) => sid !== id));
            success('Verified and added to employee records.');
        } catch {
            error('Failed to approve entries.');
        }
    };

    const handleReject = async (id: string, rejectedReason?: string, entryIds?: string[]) => {
        try {
            const updated = await pmsService.updateApprovalStatus(id, {
                status: 'REJECTED',
                rejectedReason,
                entryIds,
            });
            await refreshData();
            if (selectedApproval?.id === id) {
                if (entryIds && entryIds.length > 0 && updated) {
                    setSelectedApproval(updated);
                } else {
                    setIsDrawerOpen(false);
                }
            }
            setSelectedIds((prev) => prev.filter((sid) => sid !== id));
            success('Entries rejected.');
        } catch {
            error('Failed to reject entries.');
        }
    };

    const confirmBulkAction = async () => {
        if (!pendingBulkAction) return;
        const status = pendingBulkAction === 'approve' ? 'APPROVED' : 'REJECTED';
        try {
            await Promise.all(selectedIds.map((id) => pmsService.updateApprovalStatus(id, { status })));
            success(
                `${selectedIds.length} request${selectedIds.length === 1 ? '' : 's'} ${
                    status === 'APPROVED' ? 'approved' : 'rejected'
                }.`
            );
            setSelectedIds([]);
            setPendingBulkAction(null);
            await refreshData();
        } catch {
            error('Bulk action failed.');
        }
    };

    const handleSendReminder = async () => {
        try {
            const res = await pmsService.sendApprovalReminders();
            if (res.notified > 0) {
                success(`Sent reminders to ${res.notified} employee${res.notified === 1 ? '' : 's'}.`);
            } else {
                info('No pending manual entries require reminders.');
            }
        } catch {
            error('Failed to send reminders.');
        }
    };

    const handleExport = () => {
        if (filteredApprovals.length === 0) {
            info('Nothing to export with the current filters.');
            return;
        }
        const header = [
            'Employee',
            'Code',
            'Week Range',
            'Total Hours',
            'Billable Hours',
            'Non-Billable Hours',
            'Manual Entries',
            'Projects',
            'Submitted On',
            'Status',
        ];
        const rows = filteredApprovals.map((a) => [
            a.employeeName,
            a.employeeCode || '',
            a.weekRange,
            a.totalHours.toFixed(2),
            a.billableHours.toFixed(2),
            a.nonBillableHours.toFixed(2),
            String(a.manualEntriesCount),
            a.projects.join('; '),
            a.submittedOn,
            a.status,
        ]);
        const csv = [header, ...rows]
            .map((r) => r.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
            .join('\n');
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `timesheet-approvals-${new Date().toISOString().slice(0, 10)}.csv`;
        link.click();
        URL.revokeObjectURL(url);
        success(`Exported ${filteredApprovals.length} approval request${filteredApprovals.length === 1 ? '' : 's'}.`);
    };

    return (
        <div className="erp-page">
            <div className="erp-page-header">
                <div>
                    <h1 className="erp-page-title">Timesheet Approvals</h1>
                    <p className="erp-page-subtitle">
                        Review employee manual entries for verification. Live timer entries are automatically verified.
                    </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    {selectedIds.length > 0 && (
                        <>
                            <button
                                type="button"
                                onClick={() => setPendingBulkAction('approve')}
                                className="erp-btn erp-btn-primary"
                            >
                                <CheckCircle className="w-4 h-4" />
                                Approve ({selectedIds.length})
                            </button>
                            <button
                                type="button"
                                onClick={() => setPendingBulkAction('reject')}
                                className="erp-btn erp-btn-danger"
                            >
                                <XCircle className="w-4 h-4" />
                                Reject ({selectedIds.length})
                            </button>
                        </>
                    )}

                    <button type="button" onClick={handleSendReminder} className="erp-btn erp-btn-secondary">
                        <Bell className="w-4 h-4" />
                        Send reminder
                    </button>
                    <button type="button" onClick={handleExport} className="erp-btn erp-btn-secondary">
                        <Download className="w-4 h-4" />
                        Export CSV
                    </button>
                    <button
                        type="button"
                        onClick={refreshData}
                        className="erp-btn erp-btn-secondary px-2.5"
                        title="Refresh"
                    >
                        <RefreshCw className="w-4 h-4" />
                    </button>
                </div>
            </div>

            <ApprovalKPICards
                approvals={approvals}
                activeStatusFilter={filters.status}
                onStatusFilter={(status: ApprovalStatus | 'ALL') =>
                    setFilters((prev) => ({ ...prev, status }))
                }
            />

            <ApprovalFilters
                filters={filters}
                onFilterChange={setFilters}
                employees={employees}
                projects={projects}
            />

            <ApprovalTable
                data={filteredApprovals}
                selectedIds={selectedIds}
                onSelectionChange={setSelectedIds}
                onView={(item) => {
                    setSelectedApproval(item);
                    setIsDrawerOpen(true);
                }}
                onApprove={(id) => handleApprove(id)}
                onReject={(id) => handleReject(id)}
            />

            <TimesheetReviewDrawer
                isOpen={isDrawerOpen}
                onClose={() => setIsDrawerOpen(false)}
                approval={selectedApproval}
                onApprove={handleApprove}
                onReject={handleReject}
            />

            <ConfirmDialog
                isOpen={Boolean(pendingBulkAction)}
                title={pendingBulkAction === 'approve' ? 'Approve selected requests' : 'Reject selected requests'}
                message={`Are you sure you want to ${
                    pendingBulkAction === 'approve' ? 'verify and approve' : 'reject'
                } ${selectedIds.length} approval request${selectedIds.length === 1 ? '' : 's'}?`}
                confirmLabel={pendingBulkAction === 'approve' ? 'Approve' : 'Reject'}
                confirmVariant={pendingBulkAction === 'approve' ? 'primary' : 'danger'}
                onConfirm={confirmBulkAction}
                onCancel={() => setPendingBulkAction(null)}
            />
        </div>
    );
};

export default ApprovalsPage;
