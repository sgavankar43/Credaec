import React, { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Lock, CheckCircle } from 'lucide-react';
import { authService } from '../../services/authService';

const ResetPasswordPage: React.FC = () => {
    const [searchParams] = useSearchParams();
    const navigate = useNavigate();
    const token = searchParams.get('token') || '';

    const [password, setPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [loading, setLoading] = useState(false);
    const [success, setSuccess] = useState(false);
    const [error, setError] = useState('');

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');

        if (password.length < 8) {
            setError('Password must be at least 8 characters');
            return;
        }

        if (password !== confirmPassword) {
            setError('Passwords do not match');
            return;
        }

        if (!token) {
            setError('Invalid reset token');
            return;
        }

        setLoading(true);

        try {
            await authService.resetPassword(token, password);
            setSuccess(true);
            setTimeout(() => navigate('/login'), 3000);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Failed to reset password');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="min-h-screen bg-paper-2 flex items-center justify-center p-4">
            <div className="erp-panel w-full max-w-md p-8">
                <div className="mb-6 pb-4 border-b border-rule">
                    <h1 className="text-xl font-semibold text-ink">Reset Password</h1>
                    <p className="text-sm text-muted-ink mt-1">Enter your new password below.</p>
                </div>

                {success ? (
                    <div className="text-center py-6">
                        <CheckCircle className="h-12 w-12 text-success mx-auto mb-3" />
                        <h2 className="text-base font-semibold text-ink mb-1.5">Password reset successful</h2>
                        <p className="text-sm text-muted-ink mb-6">Redirecting to login…</p>
                        <Link
                            to="/login"
                            className="text-sm text-accent hover:text-accent-hover font-medium transition-colors"
                        >
                            Go to login
                        </Link>
                    </div>
                ) : (
                    <form onSubmit={handleSubmit} className="space-y-4">
                        <div>
                            <label htmlFor="rp-new" className="block text-sm font-medium text-ink-2 mb-1.5">
                                New password
                            </label>
                            <div className="relative">
                                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-ink" />
                                <input
                                    id="rp-new"
                                    type="password"
                                    autoComplete="new-password"
                                    required
                                    value={password}
                                    onChange={(e) => setPassword(e.target.value)}
                                    className="erp-input w-full min-h-[40px] pl-10 pr-3"
                                    placeholder="Minimum 8 characters"
                                />
                            </div>
                        </div>

                        <div>
                            <label htmlFor="rp-confirm" className="block text-sm font-medium text-ink-2 mb-1.5">
                                Confirm password
                            </label>
                            <div className="relative">
                                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-ink" />
                                <input
                                    id="rp-confirm"
                                    type="password"
                                    autoComplete="new-password"
                                    required
                                    value={confirmPassword}
                                    onChange={(e) => setConfirmPassword(e.target.value)}
                                    className="erp-input w-full min-h-[40px] pl-10 pr-3"
                                    placeholder="Re-enter new password"
                                />
                            </div>
                        </div>

                        {error && (
                            <p className="text-sm text-error">{error}</p>
                        )}

                        <button
                            type="submit"
                            disabled={loading}
                            className="erp-btn erp-btn-primary w-full min-h-[40px]"
                        >
                            {loading ? 'Updating…' : 'Reset Password'}
                        </button>
                    </form>
                )}
            </div>
        </div>
    );
};

export default ResetPasswordPage;
