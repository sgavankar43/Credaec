import React, { useState, useEffect } from 'react';
import { X, User, Mail, Briefcase, Shield, Lock, Building2, DollarSign, AlertCircle } from 'lucide-react';
import { userService, type ApiUser } from '../../../services/authService';
import { useToast } from '../../../hooks/useToast';

interface EmployeeModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSuccess: () => void;
    editingUser?: ApiUser | null;
}

const DEPARTMENTS = [
    'Top Management',
    'Structural Department',
    'Architecture Department',
    'MEP Department',
    'Project Management',
    'Quality Assurance',
    'General',
];

const EmployeeModal: React.FC<EmployeeModalProps> = ({ isOpen, onClose, onSuccess, editingUser }) => {
    const { success, error: showError } = useToast();
    const isEdit = !!editingUser;

    const [formData, setFormData] = useState({
        firstName: '',
        lastName: '',
        email: '',
        designation: '',
        department: 'General',
        password: 'Credence@2026',
        role: 'EMPLOYEE' as 'ADMIN' | 'EMPLOYEE',
        hourlyCostRate: 0,
        status: 'ACTIVE' as 'ACTIVE' | 'INACTIVE',
    });
    const [saving, setSaving] = useState(false);
    const [resetPassword, setResetPassword] = useState(false);
    const [newPassword, setNewPassword] = useState('Credence@2026');

    useEffect(() => {
        if (editingUser) {
            const parts = editingUser.name.split(' ');
            setFormData({
                firstName: parts[0] || '',
                lastName: parts.slice(1).join(' ') || '',
                email: editingUser.email,
                designation: editingUser.designation || '',
                department: editingUser.department || 'General',
                password: 'Credence@2026',
                role: editingUser.role,
                hourlyCostRate: editingUser.hourlyCostRate || 0,
                status: editingUser.status as 'ACTIVE' | 'INACTIVE',
            });
        } else {
            setFormData({
                firstName: '',
                lastName: '',
                email: '',
                designation: '',
                department: 'General',
                password: 'Credence@2026',
                role: 'EMPLOYEE',
                hourlyCostRate: 0,
                status: 'ACTIVE',
            });
        }
        setResetPassword(false);
        setNewPassword('Credence@2026');
    }, [editingUser, isOpen]);

    if (!isOpen) return null;

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setSaving(true);

        try {
            const name = `${formData.firstName} ${formData.lastName}`.trim();

            if (isEdit && editingUser) {
                await userService.update(editingUser.id, {
                    name,
                    email: formData.email,
                    designation: formData.designation,
                    department: formData.department,
                    role: formData.role,
                    status: formData.status,
                    hourlyCostRate: formData.hourlyCostRate,
                });

                if (resetPassword) {
                    await userService.resetPassword(editingUser.id, newPassword);
                }

                success(`${name} updated successfully.`);
            } else {
                await userService.create({
                    name,
                    email: formData.email,
                    designation: formData.designation,
                    department: formData.department,
                    password: formData.password,
                    role: formData.role,
                    hourlyCostRate: formData.hourlyCostRate,
                });
                success(`${name} created successfully.`);
            }

            onSuccess();
            onClose();
        } catch {
            showError(isEdit ? 'Failed to update employee' : 'Failed to create employee');
        } finally {
            setSaving(false);
        }
    };

    const inputClass = "w-full pl-9 pr-3 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0066B3]/20 focus:border-[#0066B3] transition-all bg-white text-slate-900 placeholder:text-slate-400";
    const labelClass = "text-xs font-medium text-slate-600 mb-1.5 block";

    return (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto animate-in fade-in zoom-in duration-200">

                {/* Header */}
                <div className="flex items-center justify-between px-8 pt-8 pb-6 border-b border-slate-100">
                    <div>
                        <h2 className="text-xl font-semibold text-slate-900">
                            {isEdit ? 'Edit Team Member' : 'Add New Team Member'}
                        </h2>
                        <p className="text-sm text-slate-500 mt-0.5">
                            {isEdit ? 'Update employee information and permissions' : 'Create account and assign role'}
                        </p>
                    </div>
                    <button
                        onClick={onClose}
                        className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-full transition-colors"
                    >
                        <X className="h-5 w-5" />
                    </button>
                </div>

                {/* Form */}
                <form onSubmit={handleSubmit} className="px-8 py-6 space-y-8">

                    {/* Section: Personal Information */}
                    <div>
                        <h3 className="text-sm font-semibold text-slate-900 mb-4 flex items-center gap-2">
                            <div className="w-6 h-6 rounded-md bg-[#0066B3]/10 flex items-center justify-center">
                                <User className="h-3.5 w-3.5 text-[#0066B3]" />
                            </div>
                            Personal Information
                        </h3>
                        <div className="grid grid-cols-2 gap-4">
                            <div>
                                <label className={labelClass}>First Name</label>
                                <div className="relative">
                                    <User className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
                                    <input
                                        type="text"
                                        required
                                        className={inputClass}
                                        placeholder="John"
                                        value={formData.firstName}
                                        onChange={e => setFormData({ ...formData, firstName: e.target.value })}
                                    />
                                </div>
                            </div>
                            <div>
                                <label className={labelClass}>Last Name</label>
                                <div className="relative">
                                    <User className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
                                    <input
                                        type="text"
                                        required
                                        className={inputClass}
                                        placeholder="Doe"
                                        value={formData.lastName}
                                        onChange={e => setFormData({ ...formData, lastName: e.target.value })}
                                    />
                                </div>
                            </div>
                        </div>
                        <div className="mt-4">
                            <label className={labelClass}>Email Address</label>
                            <div className="relative">
                                <Mail className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
                                <input
                                    type="email"
                                    required
                                    className={inputClass}
                                    placeholder="john.doe@credaec.in"
                                    value={formData.email}
                                    onChange={e => setFormData({ ...formData, email: e.target.value })}
                                />
                            </div>
                        </div>
                    </div>

                    {/* Section: Work Details */}
                    <div>
                        <h3 className="text-sm font-semibold text-slate-900 mb-4 flex items-center gap-2">
                            <div className="w-6 h-6 rounded-md bg-[#F7941D]/10 flex items-center justify-center">
                                <Briefcase className="h-3.5 w-3.5 text-[#F7941D]" />
                            </div>
                            Work Details
                        </h3>
                        <div className="grid grid-cols-2 gap-4">
                            <div>
                                <label className={labelClass}>Department</label>
                                <div className="relative">
                                    <Building2 className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
                                    <select
                                        className={inputClass}
                                        value={formData.department}
                                        onChange={e => setFormData({ ...formData, department: e.target.value })}
                                    >
                                        {DEPARTMENTS.map(d => (
                                            <option key={d} value={d.trim()}>{d.trim()}</option>
                                        ))}
                                    </select>
                                </div>
                            </div>
                            <div>
                                <label className={labelClass}>Designation</label>
                                <div className="relative">
                                    <Briefcase className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
                                    <input
                                        type="text"
                                        required
                                        className={inputClass}
                                        placeholder="e.g. Senior Engineer"
                                        value={formData.designation}
                                        onChange={e => setFormData({ ...formData, designation: e.target.value })}
                                    />
                                </div>
                            </div>
                        </div>
                        <div className="mt-4">
                            <label className={labelClass}>Hourly Cost Rate (INR)</label>
                            <div className="relative">
                                <DollarSign className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
                                <input
                                    type="number"
                                    min="0"
                                    step="0.01"
                                    className={inputClass}
                                    placeholder="0.00"
                                    value={formData.hourlyCostRate || ''}
                                    onChange={e => setFormData({ ...formData, hourlyCostRate: parseFloat(e.target.value) || 0 })}
                                />
                            </div>
                        </div>
                    </div>

                    {/* Section: Access & Permissions */}
                    <div>
                        <h3 className="text-sm font-semibold text-slate-900 mb-4 flex items-center gap-2">
                            <div className="w-6 h-6 rounded-md bg-purple-100 flex items-center justify-center">
                                <Shield className="h-3.5 w-3.5 text-purple-600" />
                            </div>
                            Access &amp; Permissions
                        </h3>

                        {/* Role Selection */}
                        <div className="grid grid-cols-2 gap-4 mb-4">
                            <label className={`
                                relative flex flex-col items-center justify-center p-4 rounded-xl border-2 cursor-pointer transition-all
                                ${formData.role === 'EMPLOYEE'
                                    ? 'border-[#0066B3] bg-[#0066B3]/5'
                                    : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50'}
                            `}>
                                <input
                                    type="radio"
                                    name="role"
                                    value="EMPLOYEE"
                                    checked={formData.role === 'EMPLOYEE'}
                                    onChange={() => setFormData({ ...formData, role: 'EMPLOYEE' })}
                                    className="absolute opacity-0"
                                />
                                <User className={`h-6 w-6 mb-2 ${formData.role === 'EMPLOYEE' ? 'text-[#0066B3]' : 'text-slate-400'}`} />
                                <span className={`text-sm font-semibold ${formData.role === 'EMPLOYEE' ? 'text-[#0066B3]' : 'text-slate-600'}`}>Employee</span>
                                <span className="text-[10px] text-slate-400 mt-1">Standard Access</span>
                            </label>

                            <label className={`
                                relative flex flex-col items-center justify-center p-4 rounded-xl border-2 cursor-pointer transition-all
                                ${formData.role === 'ADMIN'
                                    ? 'border-purple-500 bg-purple-50'
                                    : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50'}
                            `}>
                                <input
                                    type="radio"
                                    name="role"
                                    value="ADMIN"
                                    checked={formData.role === 'ADMIN'}
                                    onChange={() => setFormData({ ...formData, role: 'ADMIN' })}
                                    className="absolute opacity-0"
                                />
                                <Shield className={`h-6 w-6 mb-2 ${formData.role === 'ADMIN' ? 'text-purple-600' : 'text-slate-400'}`} />
                                <span className={`text-sm font-semibold ${formData.role === 'ADMIN' ? 'text-purple-700' : 'text-slate-600'}`}>Admin</span>
                                <span className="text-[10px] text-slate-400 mt-1">Full Control</span>
                            </label>
                        </div>

                        {/* Status (edit mode only) */}
                        {isEdit && (
                            <div className="mb-4">
                                <label className={labelClass}>Account Status</label>
                                <div className="grid grid-cols-2 gap-4">
                                    <label className={`
                                        relative flex items-center justify-center py-3 rounded-lg border-2 cursor-pointer transition-all text-sm font-medium
                                        ${formData.status === 'ACTIVE'
                                            ? 'border-emerald-500 bg-emerald-50 text-emerald-700'
                                            : 'border-slate-200 text-slate-500 hover:border-slate-300'}
                                    `}>
                                        <input
                                            type="radio"
                                            name="status"
                                            value="ACTIVE"
                                            checked={formData.status === 'ACTIVE'}
                                            onChange={() => setFormData({ ...formData, status: 'ACTIVE' })}
                                            className="absolute opacity-0"
                                        />
                                        Active
                                    </label>
                                    <label className={`
                                        relative flex items-center justify-center py-3 rounded-lg border-2 cursor-pointer transition-all text-sm font-medium
                                        ${formData.status === 'INACTIVE'
                                            ? 'border-slate-400 bg-slate-100 text-slate-600'
                                            : 'border-slate-200 text-slate-500 hover:border-slate-300'}
                                    `}>
                                        <input
                                            type="radio"
                                            name="status"
                                            value="INACTIVE"
                                            checked={formData.status === 'INACTIVE'}
                                            onChange={() => setFormData({ ...formData, status: 'INACTIVE' })}
                                            className="absolute opacity-0"
                                        />
                                        Inactive
                                    </label>
                                </div>
                            </div>
                        )}

                        {/* Password */}
                        <div>
                            <label className={labelClass}>
                                {isEdit ? 'Password' : 'Temporary Password'}
                            </label>
                            {isEdit ? (
                                <div className="space-y-3">
                                    <label className="flex items-center gap-2 cursor-pointer">
                                        <input
                                            type="checkbox"
                                            checked={resetPassword}
                                            onChange={e => setResetPassword(e.target.checked)}
                                            className="w-4 h-4 rounded border-slate-300 text-[#0066B3] focus:ring-[#0066B3]/20"
                                        />
                                        <span className="text-sm text-slate-600">Reset password</span>
                                    </label>
                                    {resetPassword && (
                                        <div className="relative">
                                            <Lock className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
                                            <input
                                                type="text"
                                                className={inputClass}
                                                value={newPassword}
                                                onChange={e => setNewPassword(e.target.value)}
                                                placeholder="Enter new password"
                                            />
                                        </div>
                                    )}
                                </div>
                            ) : (
                                <div className="relative">
                                    <Lock className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
                                    <input
                                        type="text"
                                        required
                                        className={inputClass}
                                        value={formData.password}
                                        onChange={e => setFormData({ ...formData, password: e.target.value })}
                                    />
                                </div>
                            )}
                            {isEdit && !resetPassword && (
                                <p className="text-xs text-slate-400 mt-1.5 flex items-center gap-1">
                                    <AlertCircle className="h-3 w-3" />
                                    Password unchanged. Check "Reset password" to set a new one.
                                </p>
                            )}
                        </div>
                    </div>

                    {/* Actions */}
                    <div className="flex items-center gap-3 pt-2 border-t border-slate-100">
                        <button
                            type="button"
                            onClick={onClose}
                            className="flex-1 px-4 py-2.5 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            disabled={saving}
                            className="flex-1 px-4 py-2.5 text-sm font-medium text-white bg-[#0066B3] rounded-lg hover:bg-[#003D7A] transition-colors shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                            {saving ? (
                                <span className="inline-flex items-center gap-2">
                                    <span className="inline-block animate-spin rounded-full h-4 w-4 border-b-2 border-white"></span>
                                    {isEdit ? 'Saving...' : 'Creating...'}
                                </span>
                            ) : (
                                isEdit ? 'Save Changes' : 'Create Account'
                            )}
                        </button>
                    </div>

                </form>
            </div>
        </div>
    );
};

export default EmployeeModal;
