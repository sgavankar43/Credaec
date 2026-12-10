import React, { useState } from 'react';
import { X, Lock, CheckCircle } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';

interface ChangePasswordModalProps {
    isOpen: boolean;
    onClose: () => void;
}

const ChangePasswordModal: React.FC<ChangePasswordModalProps> = ({ isOpen, onClose }) => {
    const { changePassword } = useAuth();
    const { success, error: showError } = useToast();

    const [currentPassword, setCurrentPassword] = useState('');
    const [newPassword, setNewPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [loading, setLoading] = useState(false);
    const [successMessage, setSuccessMessage] = useState('');

    if (!isOpen) return null;

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setSuccessMessage('');

        if (newPassword.length < 8) {
            showError('New password must be at least 8 characters');
            return;
        }

        if (newPassword !== confirmPassword) {
            showError('Passwords do not match');
            return;
        }

        setLoading(true);

        try {
            await changePassword(currentPassword, newPassword);
            setSuccessMessage('Password changed successfully');
            success('Password changed successfully');
            setTimeout(() => {
                handleClose();
            }, 2000);
        } catch (err) {
            showError(err instanceof Error ? err.message : 'Failed to change password');
        } finally {
            setLoading(false);
        }
    };

    const handleClose = () => {
        setCurrentPassword('');
        setNewPassword('');
        setConfirmPassword('');
        setSuccessMessage('');
        onClose();
    };

    return (
        <div className="erp-modal-backdrop">
            <div className="erp-panel w-full max-w-md shadow-popover">
                <div className="flex items-center justify-between px-6 py-4 border-b border-rule">
                    <h2 className="text-lg font-semibold text-ink">Change Password</h2>
                    <button
                        type="button"
                        onClick={handleClose}
                        aria-label="Close modal"
                        className="p-1.5 hover:bg-paper-2 rounded-input transition-colors text-muted-ink hover:text-ink"
                    >
                        <X className="h-4 w-4" />
                    </button>
                </div>

                <form onSubmit={handleSubmit} className="p-6 space-y-4">
                    {successMessage && (
                        <div className="flex items-center gap-2 p-3 bg-success-soft border border-success/30 rounded-input">
                            <CheckCircle className="h-4 w-4 text-success shrink-0" />
                            <p className="text-sm text-success">{successMessage}</p>
                        </div>
                    )}

                    <div>
                        <label htmlFor="cp-current" className="block text-sm font-medium text-ink-2 mb-1">
                            Current Password
                        </label>
                        <div className="relative">
                            <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-ink" />
                            <input
                                id="cp-current"
                                type="password"
                                required
                                value={currentPassword}
                                onChange={(e) => setCurrentPassword(e.target.value)}
                                className="erp-input w-full pl-9 pr-3"
                                placeholder="Enter current password"
                            />
                        </div>
                    </div>

                    <div>
                        <label htmlFor="cp-new" className="block text-sm font-medium text-ink-2 mb-1">
                            New Password
                        </label>
                        <div className="relative">
                            <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-ink" />
                            <input
                                id="cp-new"
                                type="password"
                                required
                                value={newPassword}
                                onChange={(e) => setNewPassword(e.target.value)}
                                className="erp-input w-full pl-9 pr-3"
                                placeholder="Minimum 8 characters"
                            />
                        </div>
                        <p className="text-xs text-muted-ink mt-1">Must be at least 8 characters</p>
                    </div>

                    <div>
                        <label htmlFor="cp-confirm" className="block text-sm font-medium text-ink-2 mb-1">
                            Confirm New Password
                        </label>
                        <div className="relative">
                            <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-ink" />
                            <input
                                id="cp-confirm"
                                type="password"
                                required
                                value={confirmPassword}
                                onChange={(e) => setConfirmPassword(e.target.value)}
                                className="erp-input w-full pl-9 pr-3"
                                placeholder="Re-enter new password"
                            />
                        </div>
                    </div>

                    <div className="flex gap-3 pt-2">
                        <button
                            type="button"
                            onClick={handleClose}
                            className="erp-btn erp-btn-secondary flex-1"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            disabled={loading}
                            className="erp-btn erp-btn-primary flex-1"
                        >
                            {loading ? 'Updating…' : 'Change Password'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
};

export default ChangePasswordModal;
