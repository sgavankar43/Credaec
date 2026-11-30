import React, { useState, useEffect, useRef } from 'react';
import { Plus, Search, Filter, MoreHorizontal, Mail, Shield, User as UserIcon, Trash2, UserCog, Power, Pencil } from 'lucide-react';
import { userService, type ApiUser } from '../../services/authService';
import { useAuth } from '../../hooks/useAuth';
import EmployeeModal from '../../components/admin/team/AddEmployeeModal';
import { useToast } from '../../hooks/useToast';
import { useRefreshOnFocus } from '../../hooks/useRefreshOnFocus';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';

const TeamPage: React.FC = () => {
    const { success, error: showError } = useToast();
    const { user: currentUser } = useAuth();
    const [users, setUsers] = useState<ApiUser[]>([]);
    const [isAddModalOpen, setIsAddModalOpen] = useState(false);
    const [editingUser, setEditingUser] = useState<ApiUser | null>(null);
    const [activeMenuId, setActiveMenuId] = useState<string | null>(null);
    const [userToDelete, setUserToDelete] = useState<ApiUser | null>(null);
    const menuRef = useRef<HTMLDivElement>(null);
    const activeMenuIdRef = useRef<string | null>(null);

    useEffect(() => {
        activeMenuIdRef.current = activeMenuId;
    });

    const refreshUsers = async () => {
        try {
            setUsers(await userService.getAll());
        } catch {
            showError('Failed to load users');
        }
    };

    useEffect(() => {
        refreshUsers();
    }, []);

    useRefreshOnFocus(() => { refreshUsers(); });

    useEffect(() => {
        const handler = (e: MouseEvent) => {
            if (activeMenuIdRef.current && menuRef.current && !menuRef.current.contains(e.target as Node)) {
                setActiveMenuId(null);
            }
        };
        document.addEventListener('mousedown', handler);
        return () => document.removeEventListener('mousedown', handler);
    }, []);

    const getRoleBadge = (role: string) => {
        if (role === 'ADMIN') {
            return (
                <span className="inline-flex items-center px-2.5 py-1 rounded-md text-xs font-semibold bg-purple-50 text-purple-700 border border-purple-100">
                    <Shield className="h-3 w-3 mr-1" />
                    Admin
                </span>
            );
        }
        return (
            <span className="inline-flex items-center px-2.5 py-1 rounded-md text-xs font-semibold bg-blue-50 text-blue-700 border border-blue-100">
                <UserIcon className="h-3 w-3 mr-1" />
                Employee
            </span>
        );
    };

    const getStatusBadge = (status: string) => {
        if (status === 'ACTIVE') {
            return (
                <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-100">
                    Active
                </span>
            );
        }
        return (
            <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold bg-slate-100 text-slate-500 border border-slate-200">
                Inactive
            </span>
        );
    };

    const handleToggleRole = async (user: ApiUser) => {
        const newRole = user.role === 'ADMIN' ? 'EMPLOYEE' : 'ADMIN';
        try {
            await userService.update(user.id, { role: newRole });
            await refreshUsers();
            setActiveMenuId(null);
            success(`${user.name} is now ${newRole.toLowerCase()}.`);
        } catch {
            showError('Failed to update role');
        }
    };

    const handleToggleStatus = async (user: ApiUser) => {
        const newStatus = user.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
        try {
            await userService.update(user.id, { status: newStatus });
            await refreshUsers();
            setActiveMenuId(null);
            success(`${user.name} is now ${newStatus.toLowerCase()}.`);
        } catch {
            showError('Failed to update status');
        }
    };

    const handleDelete = (user: ApiUser) => {
        setUserToDelete(user);
        setActiveMenuId(null);
    };

    const confirmDelete = async () => {
        if (userToDelete) {
            if (currentUser && currentUser.id === userToDelete.id) {
                showError('You cannot delete your own account.');
                setUserToDelete(null);
                return;
            }
            try {
                await userService.deleteUser(userToDelete.id);
                await refreshUsers();
                success(`Employee "${userToDelete.name}" removed.`);
            } catch {
                showError('Failed to delete user');
            }
        }
        setUserToDelete(null);
    };

    return (
        <div className="max-w-[1600px] mx-auto p-8">

            {/* Header */}
            <div className="flex items-center justify-between mb-8">
                <div>
                    <h1 className="text-2xl font-bold text-slate-900">Team Management</h1>
                    <p className="text-slate-500 text-sm mt-1">Manage employees, roles, and access permissions</p>
                </div>
                <button
                    onClick={() => setIsAddModalOpen(true)}
                    className="flex items-center px-4 py-2 bg-blue-600 text-white text-sm font-medium rounded-lg hover:bg-blue-700 transition-colors shadow-sm shadow-blue-200"
                >
                    <Plus className="h-4 w-4 mr-2" />
                    Add Employee
                </button>
            </div>

            {/* Filters */}
            <div className="bg-white rounded-t-xl border border-slate-200 border-b-0 p-4 flex items-center justify-between">
                <div className="relative max-w-sm w-full">
                    <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                    <input
                        type="text"
                        placeholder="Search by name or email..."
                        className="w-full pl-9 pr-4 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                    />
                </div>
                <button className="flex items-center px-3 py-2 text-sm font-medium text-slate-600 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors">
                    <Filter className="h-4 w-4 mr-2 text-slate-400" />
                    Filter
                </button>
            </div>

            {/* Table */}
            <div ref={menuRef} className="bg-white border border-slate-200 rounded-b-xl overflow-hidden shadow-sm">
                <table className="w-full text-sm text-left">
                    <thead className="bg-slate-50 text-slate-500 font-medium border-b border-slate-200">
                        <tr>
                            <th className="px-6 py-4 w-16">
                                <div className="h-4 w-4 rounded border border-slate-300 bg-white"></div>
                            </th>
                            <th className="px-6 py-4">Employee</th>
                            <th className="px-6 py-4">Designation</th>
                            <th className="px-6 py-4">Role / Access</th>
                            <th className="px-6 py-4 text-center">Status</th>
                            <th className="px-6 py-4"></th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                        {users.map((user) => (
                            <tr key={user.id} className="hover:bg-slate-50/50 transition-colors group">
                                <td className="px-6 py-4">
                                    <div className="h-4 w-4 rounded border border-slate-300 bg-white"></div>
                                </td>
                                <td className="px-6 py-4">
                                    <div className="flex items-center">
                                        <div className="h-10 w-10 rounded-full bg-slate-100 flex items-center justify-center text-slate-600 font-bold border border-slate-200">
                                            {user.avatarInitials}
                                        </div>
                                        <div className="ml-3">
                                            <div className="font-semibold text-slate-900">{user.name}</div>
                                            <div className="text-slate-500 text-xs mt-0.5 flex items-center">
                                                <Mail className="h-3 w-3 mr-1" />
                                                {user.email}
                                            </div>
                                        </div>
                                    </div>
                                </td>
                                <td className="px-6 py-4 text-slate-600 font-medium">
                                    {user.designation}
                                </td>
                                <td className="px-6 py-4">
                                    {getRoleBadge(user.role)}
                                </td>
                                <td className="px-6 py-4 text-center">
                                    {getStatusBadge(user.status)}
                                </td>
                                <td className="px-6 py-4 text-right">
                                    <div className="relative inline-block">
                                        <button
                                            onClick={() => setActiveMenuId(activeMenuId === user.id ? null : user.id)}
                                            className="p-2 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100 opacity-0 group-hover:opacity-100 transition-all"
                                        >
                                            <MoreHorizontal className="h-5 w-5" />
                                        </button>
                                        {activeMenuId === user.id && (
                                            <div className="absolute right-0 mt-2 w-52 bg-white rounded-lg shadow-lg border border-slate-200 py-1 z-10 animate-in fade-in duration-150">
                                                <button
                                                    onClick={() => { setEditingUser(user); setActiveMenuId(null); }}
                                                    className="w-full px-4 py-2 text-left text-sm text-slate-700 hover:bg-slate-50 flex items-center"
                                                >
                                                    <Pencil className="h-4 w-4 mr-2 text-slate-400" />
                                                    Edit Details
                                                </button>
                                                <div className="h-px bg-slate-100 my-1"></div>
                                                <button
                                                    onClick={() => handleToggleRole(user)}
                                                    className="w-full px-4 py-2 text-left text-sm text-slate-700 hover:bg-slate-50 flex items-center"
                                                >
                                                    <UserCog className="h-4 w-4 mr-2 text-slate-400" />
                                                    Make {user.role === 'ADMIN' ? 'Employee' : 'Admin'}
                                                </button>
                                                <button
                                                    onClick={() => handleToggleStatus(user)}
                                                    className="w-full px-4 py-2 text-left text-sm text-slate-700 hover:bg-slate-50 flex items-center"
                                                >
                                                    <Power className="h-4 w-4 mr-2 text-slate-400" />
                                                    {user.status === 'ACTIVE' ? 'Deactivate' : 'Activate'}
                                                </button>
                                                <div className="h-px bg-slate-100 my-1"></div>
                                                <button
                                                    onClick={() => handleDelete(user)}
                                                    className="w-full px-4 py-2 text-left text-sm text-red-600 hover:bg-red-50 flex items-center"
                                                >
                                                    <Trash2 className="h-4 w-4 mr-2" />
                                                    Remove
                                                </button>
                                            </div>
                                        )}
                                    </div>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>

            <ConfirmDialog
                isOpen={!!userToDelete}
                title="Remove Employee"
                message={userToDelete ? `Are you sure you want to remove ${userToDelete.name}? This action cannot be undone.` : ''}
                confirmLabel="Remove"
                confirmVariant="danger"
                onConfirm={confirmDelete}
                onCancel={() => setUserToDelete(null)}
            />

            <EmployeeModal
                isOpen={isAddModalOpen || !!editingUser}
                onClose={() => { setIsAddModalOpen(false); setEditingUser(null); }}
                onSuccess={() => { refreshUsers(); setIsAddModalOpen(false); setEditingUser(null); }}
                editingUser={editingUser}
            />

        </div>
    );
};

export default TeamPage;
