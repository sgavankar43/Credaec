import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Mail, ArrowLeft, CheckCircle } from 'lucide-react';
import { authService } from '../../services/authService';

const ForgotPasswordPage: React.FC = () => {
    const [email, setEmail] = useState('');
    const [loading, setLoading] = useState(false);
    const [sent, setSent] = useState(false);
    const [error, setError] = useState('');

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);
        setError('');

        try {
            await authService.forgotPassword(email);
            setSent(true);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Failed to send reset email');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="min-h-screen bg-paper-2 flex items-center justify-center p-4">
            <div className="erp-panel w-full max-w-md p-8">
                <div className="mb-6 pb-4 border-b border-rule">
                    <h1 className="text-xl font-semibold text-ink">Forgot Password</h1>
                    <p className="text-sm text-muted-ink mt-1">Enter your work email to receive a password reset link.</p>
                </div>

                {sent ? (
                    <div className="text-center py-6">
                        <CheckCircle className="h-12 w-12 text-success mx-auto mb-3" />
                        <h2 className="text-base font-semibold text-ink mb-1.5">Check your email</h2>
                        <p className="text-sm text-ink-2 mb-6">
                            We sent a password reset link to <strong>{email}</strong>.
                        </p>
                        <Link
                            to="/login"
                            className="inline-flex items-center text-sm text-accent hover:text-accent-hover font-medium transition-colors"
                        >
                            <ArrowLeft className="h-4 w-4 mr-1.5" />
                            Back to login
                        </Link>
                    </div>
                ) : (
                    <>
                        <form onSubmit={handleSubmit} className="space-y-4">
                            <div>
                                <label htmlFor="fp-email" className="block text-sm font-medium text-ink-2 mb-1.5">
                                    Email address
                                </label>
                                <div className="relative">
                                    <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-ink" />
                                    <input
                                        id="fp-email"
                                        type="email"
                                        autoComplete="email"
                                        required
                                        value={email}
                                        onChange={(e) => setEmail(e.target.value)}
                                        className="erp-input w-full min-h-[40px] pl-10 pr-3"
                                        placeholder="name@credaec.in"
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
                                {loading ? 'Sending…' : 'Send Reset Link'}
                            </button>
                        </form>

                        <div className="mt-6 pt-4 border-t border-rule text-center">
                            <Link
                                to="/login"
                                className="inline-flex items-center text-sm text-muted-ink hover:text-ink transition-colors"
                            >
                                <ArrowLeft className="h-4 w-4 mr-1.5" />
                                Back to login
                            </Link>
                        </div>
                    </>
                )}
            </div>
        </div>
    );
};

export default ForgotPasswordPage;
