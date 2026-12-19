import React, { useEffect, useState } from 'react';
import { Briefcase, Building2, Hash, Lock, Mail, Shield, User, X } from 'lucide-react';
import { authService, type UserProfile } from '../../../services/authService';
import { useToast } from '../../../hooks/useToast';
import type { Role } from '../../../types/schema';

interface EmployeeModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSuccess: () => void;
    editingUser?: UserProfile | null;
}

const DEPARTMENTS = [
    'Top Management',
    'Structural Department',
    'Architecture Department',
    'MEP Department',
    'BIM Modeling',
    'Project Management',
    'Quality Assurance',
    'General',
];

const EmployeeModal: React.FC<EmployeeModalProps> = ({ isOpen, onClose, onSuccess, editingUser }) => {
    const { success, error: showError } = useToast();
    const isEdit = Boolean(editingUser);

    const [employeeCode, setEmployeeCode] = useState('');
    const [firstName, setFirstName] = useState('');
    const [lastName, setLastName] = useState('');
    const [email, setEmail] = useState('');
    const [designation, setDesignation] = useState('');
    const [department, setDepartment] = useState('General');
    const [password, setPassword] = useState('Credence@2026');
    const [role, setRole] = useState<Role>('EMPLOYEE');
    const [status, setStatus] = useState<'ACTIVE' | 'INACTIVE'>('ACTIVE');
    const [resetPassword, setResetPassword] = useState(false);
    const [newPassword, setNewPassword] = useState('Credence@2026');
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        if (editingUser) {
            const parts = editingUser.name.split(' ');
            setEmployeeCode(editingUser.employeeCode || '');
            setFirstName(parts[0] || '');
            setLastName(parts.slice(1).join(' ') || '');
            setEmail(editingUser.email);
            setDesignation(editingUser.designation || '');
            setDepartment(editingUser.department || 'General');
            setRole(editingUser.role);
            setStatus(editingUser.status === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE');
        } else {
            setEmployeeCode('');
            setFirstName('');
            setLastName('');
            setEmail('');
            setDesignation('');
            setDepartment('General');
            setPassword('Credence@2026');
            setRole('EMPLOYEE');
            setStatus('ACTIVE');
        }
        setResetPassword(false);
        setNewPassword('Credence@2026');
    }, [editingUser, isOpen]);

    if (!isOpen) return null;

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        const name = `${firstName} ${lastName}`.trim();
        if (!name || !email.trim()) {
            showError('Name and email are required.');
            return;
        }
        setSaving(true);

        try {
            if (isEdit && editingUser) {
                await authService.updateUser(editingUser.id, {
                    employeeCode: employeeCode.trim() || undefined,
                    name,
                    email: email.trim(),
                    designation: designation.trim(),
                    department,
                    role,
                    status,
                });

                if (resetPassword) {
                    await authService.resetUserPassword(editingUser.id, newPassword);
                }

                success(`${name} updated successfully.`);
            } else {
                await authService.createUser({
                    employeeCode: employeeCode.trim() || undefined,
                    name,
                    email: email.trim(),
                    password,
                    role,
                    designation: designation.trim(),
                    department,
                });
                success(`${name} onboarded successfully.`);
            }

            onSuccess();
            onClose();
        } catch (err) {
            showError(err instanceof Error ? err.message : 'Failed to save user');
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className="erp-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="emp-modal-title">
            <div className="erp-modal max-w-lg w-full">
                <div className="px-6 py-4 border-b border-rule flex items-center justify-between">
                    <div>
                        <h3 id="emp-modal-title" className="text-base font-semibold text-ink">
                            {isEdit ? 'Edit Team Member' : 'Onboard Team Member'}
                        </h3>
                        <p className="text-xs text-muted-ink mt-0.5">
                            Compensation is configured per project assignment and change request.
                        </p>
                    </div>
                    <button type="button" onClick={onClose} className="p-1.5 text-muted-ink hover:text-ink">
                        <X className="h-4 w-4" />
                    </button>
                </div>

                <form onSubmit={handleSubmit} className="p-6 space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                            <label className="block text-xs font-medium text-ink-2 mb-1">Employee Code</label>
                            <div className="relative">
                                <Hash className="h-3.5 w-3.5 text-muted-ink absolute left-3 top-1/2 -translate-y-1/2" />
                                <input
                                    type="text"
                                    value={employeeCode}
                                    onChange={e => setEmployeeCode(e.target.value.toUpperCase())}
                                    placeholder="Auto"
                                    className="erp-input pl-8 font-mono"
                                />
                            </div>
                        </div>
                        <div>
                            <label className="block text-xs font-medium text-ink-2 mb-1">
                                First Name <span className="text-error">*</span>
                            </label>
                            <div className="relative">
                                <User className="h-3.5 w-3.5 text-muted-ink absolute left-3 top-1/2 -translate-y-1/2" />
                                <input
                                    type="text"
                                    required
                                    value={firstName}
                                    onChange={e => setFirstName(e.target.value)}
                                    className="erp-input pl-8"
                                />
                            </div>
                        </div>
                        <div>
                            <label className="block text-xs font-medium text-ink-2 mb-1">Last Name</label>
                            <input
                                type="text"
                                value={lastName}
                                onChange={e => setLastName(e.target.value)}
                                className="erp-input"
                            />
                        </div>
                    </div>

                    <div>
                        <label className="block text-xs font-medium text-ink-2 mb-1">
                            Work Email <span className="text-error">*</span>
                        </label>
                        <div className="relative">
                            <Mail className="h-3.5 w-3.5 text-muted-ink absolute left-3 top-1/2 -translate-y-1/2" />
                            <input
                                type="email"
                                required
                                value={email}
                                onChange={e => setEmail(e.target.value)}
                                placeholder="name@credaec.in"
                                className="erp-input pl-8"
                            />
                        </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                            <label className="block text-xs font-medium text-ink-2 mb-1">Department</label>
                            <div className="relative">
                                <Building2 className="h-3.5 w-3.5 text-muted-ink absolute left-3 top-1/2 -translate-y-1/2" />
                                <select
                                    value={department}
                                    onChange={e => setDepartment(e.target.value)}
                                    className="erp-select pl-8"
                                >
                                    {DEPARTMENTS.map(dept => (
                                        <option key={dept} value={dept}>
                                            {dept}
                                        </option>
                                    ))}
                                </select>
                            </div>
                        </div>
                        <div>
                            <label className="block text-xs font-medium text-ink-2 mb-1">Designation</label>
                            <div className="relative">
                                <Briefcase className="h-3.5 w-3.5 text-muted-ink absolute left-3 top-1/2 -translate-y-1/2" />
                                <input
                                    type="text"
                                    value={designation}
                                    onChange={e => setDesignation(e.target.value)}
                                    placeholder="e.g. BIM Engineer"
                                    className="erp-input pl-8"
                                />
                            </div>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                            <label className="block text-xs font-medium text-ink-2 mb-1">System Role</label>
                            <div className="relative">
                                <Shield className="h-3.5 w-3.5 text-muted-ink absolute left-3 top-1/2 -translate-y-1/2" />
                                <select
                                    value={role}
                                    onChange={e => setRole(e.target.value as Role)}
                                    className="erp-select pl-8"
                                >
                                    <option value="EMPLOYEE">EMPLOYEE</option>
                                    <option value="ADMIN">ADMIN</option>
                                </select>
                            </div>
                        </div>
                        {isEdit && (
                            <div>
                                <label className="block text-xs font-medium text-ink-2 mb-1">Account Status</label>
                                <select
                                    value={status}
                                    onChange={e => setStatus(e.target.value as 'ACTIVE' | 'INACTIVE')}
                                    className="erp-select"
                                >
                                    <option value="ACTIVE">ACTIVE</option>
                                    <option value="INACTIVE">INACTIVE</option>
                                </select>
                            </div>
                        )}
                    </div>

                    {!isEdit ? (
                        <div>
                            <label className="block text-xs font-medium text-ink-2 mb-1">
                                Initial Password <span className="text-error">*</span>
                            </label>
                            <div className="relative">
                                <Lock className="h-3.5 w-3.5 text-muted-ink absolute left-3 top-1/2 -translate-y-1/2" />
                                <input
                                    type="text"
                                    required
                                    minLength={8}
                                    value={password}
                                    onChange={e => setPassword(e.target.value)}
                                    className="erp-input pl-8 font-mono"
                                />
                            </div>
                        </div>
                    ) : (
                        <div className="pt-2 border-t border-rule space-y-2">
                            <label className="flex items-center gap-2 text-xs font-medium text-ink">
                                <input
                                    type="checkbox"
                                    checked={resetPassword}
                                    onChange={e => setResetPassword(e.target.checked)}
                                />
                                Reset login password
                            </label>
                            {resetPassword && (
                                <input
                                    type="text"
                                    required
                                    minLength={8}
                                    value={newPassword}
                                    onChange={e => setNewPassword(e.target.value)}
                                    placeholder="Minimum 8 characters"
                                    className="erp-input font-mono"
                                />
                            )}
                        </div>
                    )}

                    <div className="flex justify-end gap-3 pt-3 border-t border-rule">
                        <button type="button" onClick={onClose} className="erp-btn erp-btn-secondary">
                            Cancel
                        </button>
                        <button type="submit" disabled={saving} className="erp-btn erp-btn-primary">
                            {saving ? 'Saving...' : isEdit ? 'Save Member' : 'Create Member'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
};

export default EmployeeModal;
