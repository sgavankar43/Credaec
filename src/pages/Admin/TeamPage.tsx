import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
    Edit2,
    Plus,
    Search,
    ShieldCheck,
    Trash2,
    Upload,
    UserCheck,
    UserX,
} from 'lucide-react';
import { authService, type UserProfile } from '../../services/authService';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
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
            const active = u.isActive !== false;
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
        const activeCount = users.filter(u => u.isActive !== false).length;
        const adminCount = users.filter(u => u.role === 'ADMIN').length;
        const employeeCount = users.filter(u => u.role === 'EMPLOYEE').length;
        return { total, activeCount, adminCount, employeeCount };
    }, [users]);

    const handleToggleStatus = async (u: UserProfile) => {
        const next = !(u.isActive !== false);
        try {
            await authService.updateUser(u.id, { isActive: next });
            success(`${u.name} marked ${next ? 'ACTIVE' : 'INACTIVE'}`);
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
                            placeholder="Search name, employee code, email, or department..."
                            className="erp-input pl-9"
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
                                    const active = u.isActive !== false;
                                    const isSelf = u.id === currentUser?.id;
                                    return (
                                        <tr key={u.id}>
                                            <td>
                                                <div className="flex items-center gap-3">
                                                    <div className="w-8 h-8 rounded bg-accent-soft text-accent font-semibold text-xs flex items-center justify-center shrink-0">
                                                        {u.avatarInitials}
                                                    </div>
                                                    <div>
                                                        <div className="font-semibold text-ink">{u.name}</div>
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
                confirmText="Delete Account"
                variant="danger"
                onConfirm={handleConfirmDelete}
                onCancel={() => setDeleteTarget(null)}
            />
        </div>
    );
};

export default TeamPage;
