import React, { useState, useEffect } from 'react';
import { Plus, Edit2, Trash2, Shield, User as UserIcon, Briefcase, X, Key } from 'lucide-react';

import { userService, type ApiUser } from '../../../services/authService';
import { useToast } from '../../../hooks/useToast';
import { useAuth } from '../../../hooks/useAuth';
import { ConfirmDialog } from '../../ui/ConfirmDialog';
import type { SecurityConfig } from '../../../services/settingsService';

const DEPARTMENTS = ['TOP MANAGEMENT', 'MANAGEMENT', 'STRUCTURAL DIVISION'];

interface UserManagementProps {
    securityData: SecurityConfig;
    onSecurityChange: (data: Partial<SecurityConfig>) => void;
}

interface UserForm {
    name: string;
    email: string;
    role: 'ADMIN' | 'EMPLOYEE';
    department: string;
    designation: string;
    password: string;
}

const EMPTY_FORM: UserForm = {
    name: '',
    email: '',
    role: 'EMPLOYEE',
    department: 'STRUCTURAL DIVISION',
    designation: '',
    password: 'Credence@2026'
};

const UserManagement: React.FC<UserManagementProps> = ({ securityData, onSecurityChange }) => {
    const { success, error: showError } = useToast();
    const { user: authUser } = useAuth();
    const [users, setUsers] = useState<ApiUser[]>([]);
    const [loading, setLoading] = useState(true);
    const [showAddModal, setShowAddModal] = useState(false);
    const [form, setForm] = useState<UserForm>(EMPTY_FORM);
    const [editingUser, setEditingUser] = useState<ApiUser | null>(null);
    const [editRole, setEditRole] = useState<'ADMIN' | 'EMPLOYEE'>('EMPLOYEE');
    const [editStatus, setEditStatus] = useState<'ACTIVE' | 'INACTIVE'>('ACTIVE');
    const [userToDelete, setUserToDelete] = useState<ApiUser | null>(null);
    const [showResetPassword, setShowResetPassword] = useState(false);
    const [resetPasswordUser, setResetPasswordUser] = useState<ApiUser | null>(null);
    const [newPassword, setNewPassword] = useState('Credence@2026');

    useEffect(() => {
        loadUsers();
    }, []);

    const loadUsers = async () => {
        try {
            const data = await userService.getAll();
            setUsers(data);
        } catch {
            showError('Failed to load users');
        } finally {
            setLoading(false);
        }
    };

    const getRoleBadge = (role: string) => {
        switch (role) {
            case 'ADMIN':
                return <span className="inline-flex items-center px-2 py-1 rounded-md text-xs font-medium bg-purple-100 text-purple-700"><Shield className="w-3 h-3 mr-1" /> Admin</span>;
            case 'PROJECT_MANAGER':
                return <span className="inline-flex items-center px-2 py-1 rounded-md text-xs font-medium bg-blue-100 text-blue-700"><Briefcase className="w-3 h-3 mr-1" /> Manager</span>;
            default:
                return <span className="inline-flex items-center px-2 py-1 rounded-md text-xs font-medium bg-slate-100 text-slate-700"><UserIcon className="w-3 h-3 mr-1" /> Employee</span>;
        }
    };

    const handleAddUser = async () => {
        if (!form.name.trim() || !form.email.trim() || !form.designation.trim() || !form.password) return;

        try {
            const newUser = await userService.create({
                name: form.name.trim(),
                email: form.email.trim(),
                role: form.role,
                department: form.department,
                designation: form.designation.trim(),
                password: form.password
            });
            setUsers([...users, newUser]);
            setShowAddModal(false);
            setForm(EMPTY_FORM);
            success(`User "${newUser.name}" added. Welcome email sent.`);
        } catch (err) {
            showError(err instanceof Error ? err.message : 'Failed to add user');
        }
    };

    const openEditUser = (user: ApiUser) => {
        setEditingUser(user);
        setEditRole(user.role);
        setEditStatus(user.status);
    };

    const handleSaveEdit = async () => {
        if (!editingUser) return;

        try {
            await userService.update(editingUser.id, {
                role: editRole,
                status: editStatus
            } as Partial<ApiUser>);
            await loadUsers();
            setEditingUser(null);
            success(`User "${editingUser.name}" updated.`);
        } catch (err) {
            showError(err instanceof Error ? err.message : 'Failed to update user');
        }
    };

    const confirmDelete = async () => {
        if (!userToDelete) return;

        try {
            await userService.deleteUser(userToDelete.id);
            await loadUsers();
            success(`User "${userToDelete.name}" deleted.`);
            setUserToDelete(null);
        } catch (err) {
            showError(err instanceof Error ? err.message : 'Failed to delete user');
        }
    };

    const handleResetPassword = async () => {
        if (!resetPasswordUser || !newPassword) return;

        try {
            await userService.resetPassword(resetPasswordUser.id, newPassword);
            success(`Password reset for "${resetPasswordUser.name}".`);
            setShowResetPassword(false);
            setResetPasswordUser(null);
            setNewPassword('Credence@2026');
        } catch (err) {
            showError(err instanceof Error ? err.message : 'Failed to reset password');
        }
    };

    const field = (
        label: string,
        input: React.ReactNode
    ) => (
        <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">{label}</label>
            {input}
        </div>
    );

    const inputClass = "w-full text-sm border-slate-300 rounded-lg focus:ring-blue-500 focus:border-blue-500";

    if (loading) {
        return (
            <div className="flex items-center justify-center py-12">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
            </div>
        );
    }

    return (
        <div className="space-y-6">

            {/* Header / Add User */}
            <div className="flex justify-between items-center bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
                <div>
                    <h3 className="text-lg font-semibold text-slate-900">User Management</h3>
                    <p className="text-sm text-slate-500">Manage access and permissions for your team.</p>
                </div>
                <button
                    onClick={() => { setForm(EMPTY_FORM); setShowAddModal(true); }}
                    className="flex items-center px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 text-sm font-medium transition-colors"
                >
                    <Plus className="h-4 w-4 mr-2" />
                    Add User
                </button>
            </div>

            {/* Users Table */}
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm">
                <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                        <thead className="bg-slate-50 text-slate-500 font-medium border-b border-slate-200">
                            <tr>
                                <th className="px-6 py-4">Name</th>
                                <th className="px-6 py-4">Role</th>
                                <th className="px-6 py-4">Status</th>
                                <th className="px-6 py-4 text-right">Actions</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {users.map((user) => (
                                <tr key={user.id} className="hover:bg-slate-50">
                                    <td className="px-6 py-4">
                                        <div className="font-medium text-slate-900">{user.name}</div>
                                        <div className="text-xs text-slate-500">{user.email}</div>
                                    </td>
                                    <td className="px-6 py-4">
                                        {getRoleBadge(user.role)}
                                    </td>
                                    <td className="px-6 py-4">
                                        <span className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-medium ${user.status === 'ACTIVE'
                                            ? 'bg-emerald-100 text-emerald-700'
                                            : 'bg-slate-100 text-slate-500'
                                            }`}>
                                            {user.status}
                                        </span>
                                    </td>
                                    <td className="px-6 py-4 text-right">
                                        <div className="flex items-center justify-end space-x-2">
                                            <button
                                                onClick={() => openEditUser(user)}
                                                title="Edit role & status"
                                                className="p-1 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded"
                                            >
                                                <Edit2 className="h-4 w-4" />
                                            </button>
                                            <button
                                                onClick={() => { setResetPasswordUser(user); setShowResetPassword(true); }}
                                                title="Reset password"
                                                className="p-1 text-slate-400 hover:text-amber-600 hover:bg-amber-50 rounded"
                                            >
                                                <Key className="h-4 w-4" />
                                            </button>
                                            <button
                                                onClick={() => setUserToDelete(user)}
                                                disabled={authUser?.id === user.id}
                                                title={authUser?.id === user.id ? 'You cannot delete your own account' : 'Delete user'}
                                                className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded disabled:opacity-30 disabled:hover:text-slate-400 disabled:hover:bg-transparent"
                                            >
                                                <Trash2 className="h-4 w-4" />
                                            </button>
                                        </div>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>

            {/* Role Permissions */}
            <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm">
                <h3 className="text-lg font-semibold text-slate-900 mb-4">Role Permissions</h3>
                <div className="space-y-3">
                    <div className="flex justify-between items-center py-2 border-b border-slate-100">
                        <div>
                            <span className="font-medium text-slate-900">Allow Admin to Switch to Employee View</span>
                            <p className="text-xs text-slate-500">Admins can toggle between Admin Portal and Employee Dashboard.</p>
                        </div>
                        <button
                            onClick={() => onSecurityChange({ allowAdminRoleSwitch: !securityData.allowAdminRoleSwitch })}
                            className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${securityData.allowAdminRoleSwitch ? 'bg-blue-600' : 'bg-slate-200'}`}
                        >
                            <span className={`inline-block h-4 w-4 transform rounded-full bg-white transition ${securityData.allowAdminRoleSwitch ? 'translate-x-6' : 'translate-x-1'}`} />
                        </button>
                    </div>
                </div>
            </div>

            {/* Add User Modal */}
            {showAddModal && (
                <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
                    <div className="bg-white rounded-xl shadow-xl w-full max-w-md p-6">
                        <div className="flex items-center justify-between mb-4">
                            <h2 className="text-xl font-bold text-slate-900">Add User</h2>
                            <button onClick={() => setShowAddModal(false)} className="p-1 text-slate-400 hover:text-slate-600 rounded">
                                <X className="h-5 w-5" />
                            </button>
                        </div>

                        <div className="space-y-4">
                            {field('Full Name', (
                                <input
                                    type="text"
                                    className={inputClass}
                                    placeholder="e.g. Rahul Sharma"
                                    value={form.name}
                                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                                    autoFocus
                                />
                            ))}

                            {field('Email', (
                                <input
                                    type="email"
                                    className={inputClass}
                                    placeholder="e.g. rahul@credaec.in"
                                    value={form.email}
                                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                                />
                            ))}

                            <div className="grid grid-cols-2 gap-4">
                                {field('Role', (
                                    <select
                                        className={inputClass}
                                        value={form.role}
                                        onChange={(e) => setForm({ ...form, role: e.target.value as UserForm['role'] })}
                                    >
                                        <option value="EMPLOYEE">Employee</option>
                                        <option value="ADMIN">Admin</option>
                                    </select>
                                ))}

                                {field('Department', (
                                    <select
                                        className={inputClass}
                                        value={form.department}
                                        onChange={(e) => setForm({ ...form, department: e.target.value })}
                                    >
                                        {DEPARTMENTS.map(d => <option key={d} value={d}>{d}</option>)}
                                    </select>
                                ))}
                            </div>

                            {field('Designation', (
                                <input
                                    type="text"
                                    className={inputClass}
                                    placeholder="e.g. Jr. Structural Engineer"
                                    value={form.designation}
                                    onChange={(e) => setForm({ ...form, designation: e.target.value })}
                                />
                            ))}

                            {field('Initial Password', (
                                <input
                                    type="text"
                                    className={inputClass}
                                    value={form.password}
                                    onChange={(e) => setForm({ ...form, password: e.target.value })}
                                />
                            ))}
                        </div>

                        <div className="mt-6 flex justify-end space-x-3">
                            <button onClick={() => setShowAddModal(false)} className="px-4 py-2 text-slate-600 hover:bg-slate-100 rounded-lg font-medium">Cancel</button>
                            <button
                                onClick={handleAddUser}
                                disabled={!form.name.trim() || !form.email.trim() || !form.designation.trim() || !form.password}
                                className="px-4 py-2 bg-blue-600 text-white rounded-lg font-medium hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                                Add User
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Edit User Modal */}
            {editingUser && (
                <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
                    <div className="bg-white rounded-xl shadow-xl w-full max-w-md p-6">
                        <div className="flex items-center justify-between mb-4">
                            <div>
                                <h2 className="text-xl font-bold text-slate-900">Edit User</h2>
                                <p className="text-sm text-slate-500">{editingUser.name} • {editingUser.email}</p>
                            </div>
                            <button onClick={() => setEditingUser(null)} className="p-1 text-slate-400 hover:text-slate-600 rounded">
                                <X className="h-5 w-5" />
                            </button>
                        </div>

                        <div className="space-y-4">
                            <div>
                                <label className="block text-sm font-medium text-slate-700 mb-1">Role</label>
                                <select
                                    className={inputClass}
                                    value={editRole}
                                    onChange={(e) => setEditRole(e.target.value as 'ADMIN' | 'EMPLOYEE')}
                                >
                                    <option value="EMPLOYEE">Employee</option>
                                    <option value="ADMIN">Admin</option>
                                </select>
                            </div>

                            <div>
                                <label className="block text-sm font-medium text-slate-700 mb-1">Status</label>
                                <select
                                    className={inputClass}
                                    value={editStatus}
                                    onChange={(e) => setEditStatus(e.target.value as 'ACTIVE' | 'INACTIVE')}
                                >
                                    <option value="ACTIVE">Active</option>
                                    <option value="INACTIVE">Inactive</option>
                                </select>
                            </div>
                        </div>

                        <div className="mt-6 flex justify-end space-x-3">
                            <button onClick={() => setEditingUser(null)} className="px-4 py-2 text-slate-600 hover:bg-slate-100 rounded-lg font-medium">Cancel</button>
                            <button onClick={handleSaveEdit} className="px-4 py-2 bg-blue-600 text-white rounded-lg font-medium hover:bg-blue-700">
                                Save Changes
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Reset Password Modal */}
            {showResetPassword && resetPasswordUser && (
                <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
                    <div className="bg-white rounded-xl shadow-xl w-full max-w-md p-6">
                        <div className="flex items-center justify-between mb-4">
                            <div>
                                <h2 className="text-xl font-bold text-slate-900">Reset Password</h2>
                                <p className="text-sm text-slate-500">{resetPasswordUser.name} • {resetPasswordUser.email}</p>
                            </div>
                            <button onClick={() => { setShowResetPassword(false); setResetPasswordUser(null); }} className="p-1 text-slate-400 hover:text-slate-600 rounded">
                                <X className="h-5 w-5" />
                            </button>
                        </div>

                        <div className="space-y-4">
                            {field('New Password', (
                                <input
                                    type="text"
                                    className={inputClass}
                                    value={newPassword}
                                    onChange={(e) => setNewPassword(e.target.value)}
                                />
                            ))}
                        </div>

                        <div className="mt-6 flex justify-end space-x-3">
                            <button onClick={() => { setShowResetPassword(false); setResetPasswordUser(null); }} className="px-4 py-2 text-slate-600 hover:bg-slate-100 rounded-lg font-medium">Cancel</button>
                            <button onClick={handleResetPassword} className="px-4 py-2 bg-amber-600 text-white rounded-lg font-medium hover:bg-amber-700">
                                Reset Password
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Delete Confirmation */}
            <ConfirmDialog
                isOpen={!!userToDelete}
                title="Delete User"
                message={userToDelete ? `Are you sure you want to delete "${userToDelete.name}"? This action cannot be undone.` : ''}
                confirmLabel="Delete"
                confirmVariant="danger"
                onConfirm={confirmDelete}
                onCancel={() => setUserToDelete(null)}
            />

        </div>
    );
};

export default UserManagement;
