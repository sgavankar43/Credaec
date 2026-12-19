import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
    Briefcase,
    Edit2,
    Eye,
    Plus,
    Search,
    ShieldCheck,
    Trash2,
    Upload,
    UserCheck,
    UserX,
    X,
} from 'lucide-react';
import { authService, type UserProfile, type UserWorkSummary } from '../../services/authService';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import { formatCurrency } from '../../lib/currency';
import EmployeeModal from '../../components/admin/team/AddEmployeeModal';
import BulkUploadModal from '../../components/admin/team/BulkUploadModal';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';

const TeamPage: React.FC = () => {
    const { user: currentUser } = useAuth();
    const { success, error: showError } = useToast();

    const [users, setUsers] = useState<UserProfile[]>([]);
    const [loading, setLoading] = useState(true);
    const [searchQuery, setSearchQuery] = useState('');
    const [roleFilter, setRoleFilter] = useState<'ALL' | 'ADMIN' | 'EMPLOYEE'>('ALL');
    const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'INACTIVE'>('ALL');

    const [isAddOpen, setIsAddOpen] = useState(false);
    const [isBulkOpen, setIsBulkOpen] = useState(false);
    const [editingUser, setEditingUser] = useState<UserProfile | null>(null);
    const [deleteTarget, setDeleteTarget] = useState<UserProfile | null>(null);

    const [summaryOpen, setSummaryOpen] = useState(false);
    const [summaryLoading, setSummaryLoading] = useState(false);
    const [summaryData, setSummaryData] = useState<UserWorkSummary | null>(null);

    const loadUsers = useCallback(async () => {
        setLoading(true);
        try {
            const list = await authService.getUsers();
            setUsers(Array.isArray(list) ? list : []);
        } catch (err) {
            showError(err instanceof Error ? err.message : 'Failed to load team directory');
        } finally {
            setLoading(false);
        }
    }, [showError]);

    useEffect(() => {
        loadUsers();
    }, [loadUsers]);

    const filtered = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        return users.filter(u => {
            if (roleFilter !== 'ALL' && u.role !== roleFilter) return false;
            const active = u.status === 'ACTIVE';
            if (statusFilter === 'ACTIVE' && !active) return false;
            if (statusFilter === 'INACTIVE' && active) return false;
            if (!q) return true;
            return (
                u.name.toLowerCase().includes(q) ||
                u.email.toLowerCase().includes(q) ||
                (u.employeeCode || '').toLowerCase().includes(q) ||
                (u.department || '').toLowerCase().includes(q) ||
                (u.designation || '').toLowerCase().includes(q)
            );
        });
    }, [users, searchQuery, roleFilter, statusFilter]);

    const metrics = useMemo(() => {
        const total = users.length;
        const activeCount = users.filter(u => u.status === 'ACTIVE').length;
        const adminCount = users.filter(u => u.role === 'ADMIN').length;
        const employeeCount = users.filter(u => u.role === 'EMPLOYEE').length;
        return { total, activeCount, adminCount, employeeCount };
    }, [users]);

    const handleToggleStatus = async (u: UserProfile) => {
        const nextStatus: 'ACTIVE' | 'INACTIVE' = u.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
        try {
            await authService.updateUser(u.id, { status: nextStatus });
            success(`${u.name} marked ${nextStatus}`);
            await loadUsers();
        } catch (err) {
            showError(err instanceof Error ? err.message : 'Failed to update status');
        }
    };

    const handleConfirmDelete = async () => {
        if (!deleteTarget) return;
        try {
            await authService.deleteUser(deleteTarget.id);
            success(`Deleted ${deleteTarget.name}`);
            setDeleteTarget(null);
            await loadUsers();
        } catch (err) {
            showError(err instanceof Error ? err.message : 'Failed to delete user');
            setDeleteTarget(null);
        }
    };

    const handleViewRecord = async (u: UserProfile) => {
        setSummaryOpen(true);
        setSummaryLoading(true);
        setSummaryData(null);
        try {
            const res = await authService.getUserWorkSummary(u.id);
            setSummaryData(res);
        } catch (err) {
            showError(err instanceof Error ? err.message : 'Failed to load employee work record');
            setSummaryOpen(false);
        } finally {
            setSummaryLoading(false);
        }
    };

    const summaryTotals = useMemo(() => {
        if (!summaryData) return { hours: 0, basePay: 0, crPay: 0, totalPay: 0 };
        const hours = summaryData.projects.reduce(
            (s, p) => s + Number(p.baseHoursLogged || 0) + Number(p.crHoursLogged || 0),
            0,
        );
        const basePay = summaryData.projects.reduce((s, p) => s + Number(p.projectBasePay || 0), 0);
        const crPay = summaryData.projects.reduce((s, p) => s + Number(p.lastMinuteChangePay || 0), 0);
        return { hours, basePay, crPay, totalPay: basePay + crPay };
    }, [summaryData]);

    return (
        <div className="erp-page">
            <div className="erp-page-header">
                <div>
                    <h1 className="erp-page-title">Team &amp; Employees</h1>
                    <p className="erp-page-subtitle">
                        Employee onboarding directory, access roles, and bulk CSV upload. Project compensation is set
                        per assignment.
                    </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    <button type="button" onClick={() => setIsBulkOpen(true)} className="erp-btn erp-btn-secondary">
                        <Upload className="w-4 h-4" />
                        Bulk Upload CSV
                    </button>
                    <button
                        type="button"
                        onClick={() => {
                            setEditingUser(null);
                            setIsAddOpen(true);
                        }}
                        className="erp-btn erp-btn-primary"
                    >
                        <Plus className="w-4 h-4" />
                        Add Member
                    </button>
                </div>
            </div>

            <div className="erp-ledger">
                <div className="erp-ledger-cell">
                    <span className="erp-ledger-label">Total Accounts</span>
                    <div className="erp-ledger-value text-ink">{metrics.total}</div>
                    <span className="text-xs text-muted-ink">{metrics.activeCount} active in system</span>
                </div>
                <div className="erp-ledger-cell">
                    <span className="erp-ledger-label">Delivery Team (Employees)</span>
                    <div className="erp-ledger-value text-ink">{metrics.employeeCount}</div>
                    <span className="text-xs text-muted-ink">Eligible for project &amp; CR allocation</span>
                </div>
                <div className="erp-ledger-cell">
                    <span className="erp-ledger-label">Administrators</span>
                    <div className="erp-ledger-value text-ink">{metrics.adminCount}</div>
                    <span className="text-xs text-muted-ink">Full FX, payout &amp; audit access</span>
                </div>
                <div className="erp-ledger-cell">
                    <span className="erp-ledger-label">Compensation Policy</span>
                    <div className="erp-ledger-value text-ink text-lg">Per-Project</div>
                    <span className="text-xs text-muted-ink">Fixed Base Pay + Change Request Fee</span>
                </div>
            </div>

            <div className="erp-panel overflow-hidden">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 px-4 py-3 border-b border-rule bg-paper-2/50">
                    <div className="relative flex-1 max-w-md">
                        <Search className="w-4 h-4 text-muted-ink absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                            type="text"
                            value={searchQuery}
                            onChange={e => setSearchQuery(e.target.value)}
                            placeholder="Search name, employee code, email, or department…"
                            className="erp-input w-full pl-9"
                        />
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                        <select
                            value={roleFilter}
                            onChange={e => setRoleFilter(e.target.value as 'ALL' | 'ADMIN' | 'EMPLOYEE')}
                            className="erp-select w-auto"
                            aria-label="Filter by role"
                        >
                            <option value="ALL">All Roles</option>
                            <option value="EMPLOYEE">EMPLOYEE</option>
                            <option value="ADMIN">ADMIN</option>
                        </select>
                        <select
                            value={statusFilter}
                            onChange={e => setStatusFilter(e.target.value as 'ALL' | 'ACTIVE' | 'INACTIVE')}
                            className="erp-select w-auto"
                            aria-label="Filter by status"
                        >
                            <option value="ALL">All Status</option>
                            <option value="ACTIVE">ACTIVE</option>
                            <option value="INACTIVE">INACTIVE</option>
                        </select>
                    </div>
                </div>

                {loading ? (
                    <div className="p-8 text-center text-sm text-muted-ink">Loading team directory…</div>
                ) : filtered.length === 0 ? (
                    <div className="p-10 text-center text-sm text-muted-ink">No matching users found.</div>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="erp-table">
                            <thead>
                                <tr>
                                    <th>Code &amp; Member</th>
                                    <th>Email</th>
                                    <th>Department &amp; Designation</th>
                                    <th>Role</th>
                                    <th>Status</th>
                                    <th className="text-right">Actions</th>
                                </tr>
                            </thead>
                            <tbody>
                                {filtered.map(u => {
                                    const active = u.status === 'ACTIVE';
                                    const isSelf = u.id === currentUser?.id;
                                    return (
                                        <tr key={u.id}>
                                            <td>
                                                <div className="flex items-center gap-3">
                                                    <div className="w-8 h-8 rounded bg-accent-soft text-accent font-semibold text-xs flex items-center justify-center shrink-0">
                                                        {u.avatarInitials}
                                                    </div>
                                                    <div>
                                                        <button
                                                            type="button"
                                                            onClick={() => handleViewRecord(u)}
                                                            className="font-semibold text-ink hover:text-accent text-left"
                                                        >
                                                            {u.name}
                                                        </button>
                                                        <div className="text-xs font-mono text-muted-ink">
                                                            {u.employeeCode || '-'}
                                                        </div>
                                                    </div>
                                                </div>
                                            </td>
                                            <td className="text-xs font-mono text-ink-2">{u.email}</td>
                                            <td>
                                                <div className="text-sm text-ink">{u.designation || '-'}</div>
                                                <div className="text-xs text-muted-ink">{u.department || 'General'}</div>
                                            </td>
                                            <td>
                                                <span
                                                    className={`erp-chip ${
                                                        u.role === 'ADMIN' ? 'erp-chip-accent' : 'erp-chip-neutral'
                                                    }`}
                                                >
                                                    {u.role === 'ADMIN' && <ShieldCheck className="w-3 h-3 mr-1 inline" />}
                                                    {u.role}
                                                </span>
                                            </td>
                                            <td>
                                                <span
                                                    className={`erp-chip ${
                                                        active ? 'erp-chip-success' : 'erp-chip-neutral'
                                                    }`}
                                                >
                                                    {active ? 'ACTIVE' : 'INACTIVE'}
                                                </span>
                                            </td>
                                            <td className="text-right">
                                                <div className="inline-flex items-center justify-end gap-1">
                                                    <button
                                                        type="button"
                                                        onClick={() => handleViewRecord(u)}
                                                        className="p-1.5 rounded text-muted-ink hover:text-accent hover:bg-paper-2"
                                                        title="View projects and payouts"
                                                    >
                                                        <Eye className="w-4 h-4" />
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            setEditingUser(u);
                                                            setIsAddOpen(true);
                                                        }}
                                                        className="p-1.5 rounded text-muted-ink hover:text-accent hover:bg-paper-2"
                                                        title="Edit member"
                                                    >
                                                        <Edit2 className="w-4 h-4" />
                                                    </button>
                                                    {!isSelf && (
                                                        <>
                                                            <button
                                                                type="button"
                                                                onClick={() => handleToggleStatus(u)}
                                                                className="p-1.5 rounded text-muted-ink hover:text-ink hover:bg-paper-2"
                                                                title={active ? 'Deactivate' : 'Reactivate'}
                                                            >
                                                                {active ? (
                                                                    <UserX className="w-4 h-4" />
                                                                ) : (
                                                                    <UserCheck className="w-4 h-4" />
                                                                )}
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() => setDeleteTarget(u)}
                                                                className="p-1.5 rounded text-muted-ink hover:text-error hover:bg-paper-2"
                                                                title="Delete user"
                                                            >
                                                                <Trash2 className="w-4 h-4" />
                                                            </button>
                                                        </>
                                                    )}
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>

            {summaryOpen && (
                <div className="erp-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="emp-work-title">
                    <div className="erp-modal max-w-4xl w-full">
                        <div className="flex items-center justify-between px-6 py-4 border-b border-rule">
                            <div>
                                <h2 id="emp-work-title" className="text-base font-semibold text-ink">
                                    {summaryData
                                        ? `${summaryData.user.name} (${summaryData.user.employeeCode})`
                                        : 'Employee Project & Payout Record'}
                                </h2>
                                <p className="text-xs text-muted-ink">
                                    Projects assigned, logged hours, and base + change-request compensation
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setSummaryOpen(false)}
                                className="p-1.5 text-muted-ink hover:text-ink"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>

                        <div className="p-6 space-y-5">
                            {summaryLoading || !summaryData ? (
                                <div className="py-10 text-center text-sm text-muted-ink">
                                    Loading employee project record…
                                </div>
                            ) : (
                                <>
                                    <div className="erp-ledger">
                                        <div className="erp-ledger-cell">
                                            <span className="erp-ledger-label">Projects Assigned</span>
                                            <div className="erp-ledger-value text-ink">{summaryData.projects.length}</div>
                                        </div>
                                        <div className="erp-ledger-cell">
                                            <span className="erp-ledger-label">Total Hours Logged</span>
                                            <div className="erp-ledger-value text-ink">
                                                {summaryTotals.hours.toFixed(1)}h
                                            </div>
                                        </div>
                                        <div className="erp-ledger-cell">
                                            <span className="erp-ledger-label">Base + CR Pay</span>
                                            <div className="erp-ledger-value text-success">
                                                {formatCurrency(summaryTotals.totalPay, 'INR', 0)}
                                            </div>
                                            <span className="text-xs text-muted-ink">
                                                {formatCurrency(summaryTotals.basePay, 'INR', 0)} base +{' '}
                                                {formatCurrency(summaryTotals.crPay, 'INR', 0)} CR
                                            </span>
                                        </div>
                                        <div className="erp-ledger-cell">
                                            <span className="erp-ledger-label">Payout Ledger Entries</span>
                                            <div className="erp-ledger-value text-ink">{summaryData.ledger.length}</div>
                                        </div>
                                    </div>

                                    <div className="erp-panel overflow-hidden">
                                        <div className="px-4 py-2.5 border-b border-rule bg-paper-2/50 flex items-center gap-2">
                                            <Briefcase className="w-4 h-4 text-accent" />
                                            <h3 className="text-xs font-semibold text-ink">Project Breakdown</h3>
                                        </div>
                                        {summaryData.projects.length === 0 ? (
                                            <div className="p-6 text-center text-xs text-muted-ink">
                                                No projects assigned to this member yet.
                                            </div>
                                        ) : (
                                            <div className="overflow-x-auto">
                                                <table className="erp-table text-xs">
                                                    <thead>
                                                        <tr>
                                                            <th>Project</th>
                                                            <th>Involvement</th>
                                                            <th className="text-right">Base Hrs</th>
                                                            <th className="text-right">CR Hrs</th>
                                                            <th className="text-right">Base Pay</th>
                                                            <th className="text-right">CR Pay</th>
                                                            <th className="text-right">Total</th>
                                                        </tr>
                                                    </thead>
                                                    <tbody>
                                                        {summaryData.projects.map(p => (
                                                            <tr key={p.id}>
                                                                <td>
                                                                    <Link
                                                                        to={`/admin/projects/${p.id}`}
                                                                        onClick={() => setSummaryOpen(false)}
                                                                        className="font-semibold text-accent hover:underline"
                                                                    >
                                                                        {p.projectCode}: {p.title}
                                                                    </Link>
                                                                    <div className="text-[11px] text-muted-ink">
                                                                        {p.clientName}
                                                                    </div>
                                                                </td>
                                                                <td>
                                                                    <span className="erp-chip erp-chip-neutral">
                                                                        {p.assignedRole}
                                                                    </span>
                                                                </td>
                                                                <td className="text-right font-mono">
                                                                    {Number(p.baseHoursLogged || 0).toFixed(1)}h
                                                                </td>
                                                                <td className="text-right font-mono">
                                                                    {Number(p.crHoursLogged || 0).toFixed(1)}h
                                                                </td>
                                                                <td className="text-right font-mono">
                                                                    {formatCurrency(p.projectBasePay, 'INR', 0)}
                                                                </td>
                                                                <td className="text-right font-mono">
                                                                    {formatCurrency(p.lastMinuteChangePay, 'INR', 0)}
                                                                </td>
                                                                <td className="text-right font-mono font-semibold text-ink">
                                                                    {formatCurrency(p.totalCompensation, 'INR', 0)}
                                                                </td>
                                                            </tr>
                                                        ))}
                                                    </tbody>
                                                </table>
                                            </div>
                                        )}
                                    </div>
                                </>
                            )}
                        </div>
                    </div>
                </div>
            )}

            <EmployeeModal
                isOpen={isAddOpen}
                editingUser={editingUser}
                onClose={() => {
                    setIsAddOpen(false);
                    setEditingUser(null);
                }}
                onSuccess={loadUsers}
            />

            <BulkUploadModal
                isOpen={isBulkOpen}
                existingUsers={users}
                onClose={() => setIsBulkOpen(false)}
                onSuccess={loadUsers}
            />

            <ConfirmDialog
                isOpen={Boolean(deleteTarget)}
                title="Delete User Account"
                message={`Delete "${deleteTarget?.name}" (${deleteTarget?.email})? Historical time logs and payouts may block deletion for active project members.`}
                confirmLabel="Delete Account"
                confirmVariant="danger"
                onConfirm={handleConfirmDelete}
                onCancel={() => setDeleteTarget(null)}
            />
        </div>
    );
};

export default TeamPage;
