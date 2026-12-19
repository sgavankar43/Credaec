import React, { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { Lock, Mail, ArrowRight } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';

const MicrosoftIcon = () => (
    <svg className="h-4 w-4 shrink-0" viewBox="0 0 23 23" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <path fill="currentColor" opacity="0.9" d="M1 1h10v10H1z" />
        <path fill="currentColor" opacity="0.7" d="M12 1h10v10H12z" />
        <path fill="currentColor" opacity="0.55" d="M1 12h10v10H1z" />
        <path fill="currentColor" opacity="0.8" d="M12 12h10v10H12z" />
    </svg>
);

const LoginPage: React.FC = () => {
    const navigate = useNavigate();
    const { error: toastError, info } = useToast();
    const { login, user } = useAuth();

    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [loading, setLoading] = useState(false);

    useEffect(() => {
        if (user) {
            if (user.role === 'ADMIN') navigate('/admin/dashboard');
            else navigate('/employee/dashboard');
        }
    }, [user, navigate]);

    const handleLogin = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);

        try {
            await login(email, password);
        } catch {
            toastError('Invalid email or password. Please try again.');
        } finally {
            setLoading(false);
        }
    };

    const handleMicrosoftLogin = () => {
        info('Microsoft login is not available yet. Please use email and password.');
    };

    return (
        <div className="min-h-dvh flex bg-paper text-ink">
            {/* Left Panel - Brand Architectural Column */}
            <div className="hidden lg:flex lg:w-[54%] relative overflow-hidden flex-col justify-between bg-rail">
                <div
                    className="absolute inset-0 bg-cover bg-center bg-no-repeat opacity-40"
                    style={{ backgroundImage: 'url(/team-bg.png)' }}
                />
                <div className="absolute inset-0 bg-rail/70" />

                <div className="relative z-10 p-10">
                    <div className="bg-paper rounded-card px-4 py-2.5 w-fit border border-rule">
                        <img
                            src="/credence-logo.png"
                            alt="Credence AEC Innovations"
                            width="180"
                            height="44"
                            className="h-11 w-auto"
                        />
                    </div>
                </div>

                <div className="relative z-10 p-10 space-y-6 max-w-xl">
                    <div className="space-y-3 border-t border-rail-rule pt-6">
                        <h1 className="text-3xl font-semibold text-rail-ink leading-tight max-w-[18ch]">
                            Deliver projects cleanly and protect every margin.
                        </h1>
                        <p className="text-base text-rail-muted leading-relaxed max-w-[46ch]">
                            Client-centric project setup with locked FX rates, fixed team pay, change-request isolation, live timers, and 6-month profitability audits.
                        </p>
                    </div>

                    <div className="grid grid-cols-3 gap-6 pt-5 border-t border-rail-rule text-rail-ink">
                        <div>
                            <div className="text-sm font-medium">Locked FX Setup</div>
                            <div className="text-xs text-rail-muted mt-1">Client contracts &amp; fixed base pay</div>
                        </div>
                        <div>
                            <div className="text-sm font-medium">Change Requests</div>
                            <div className="text-xs text-muted-ink text-rail-muted mt-1">Billable &amp; differential CR staffing</div>
                        </div>
                        <div>
                            <div className="text-sm font-medium">6-Month Audits</div>
                            <div className="text-xs text-rail-muted mt-1">Client margins &amp; payout ledger</div>
                        </div>
                    </div>

                    <div className="flex items-center justify-between pt-4 border-t border-rail-rule text-xs text-rail-muted">
                        <span>&copy; {new Date().getFullYear()} Credence AEC Innovations Pvt Ltd</span>
                        <span>Complete Design Excellence</span>
                    </div>
                </div>
            </div>

            {/* Right Panel - Sign In */}
            <div className="w-full lg:w-[46%] flex items-center justify-center p-6 sm:p-12 bg-paper">
                <div className="w-full max-w-sm space-y-7">
                    <div className="lg:hidden flex justify-start">
                        <img src="/credence-logo.png" alt="Credence AEC Innovations" width="160" height="40" className="h-10 w-auto" />
                    </div>

                    <div className="space-y-1.5">
                        <h2 className="text-2xl font-semibold text-ink">Sign in to Credence</h2>
                        <p className="text-sm text-muted-ink">Enter your work email and password to open your workspace.</p>
                    </div>

                    <form onSubmit={handleLogin} className="space-y-4">
                        <div>
                            <label htmlFor="login-email" className="block text-sm font-medium text-ink-2 mb-1.5">
                                Email address
                            </label>
                            <div className="relative">
                                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-ink" />
                                <input
                                    id="login-email"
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

                        <div>
                            <div className="flex items-center justify-between mb-1.5">
                                <label htmlFor="login-password" className="block text-sm font-medium text-ink-2">
                                    Password
                                </label>
                                <Link
                                    to="/forgot-password"
                                    className="text-xs font-medium text-accent hover:text-accent-hover transition-colors"
                                >
                                    Forgot password?
                                </Link>
                            </div>
                            <div className="relative">
                                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-ink" />
                                <input
                                    id="login-password"
                                    type="password"
                                    autoComplete="current-password"
                                    required
                                    value={password}
                                    onChange={(e) => setPassword(e.target.value)}
                                    className="erp-input w-full min-h-[40px] pl-10 pr-3"
                                    placeholder="Enter your password"
                                />
                            </div>
                        </div>

                        <button
                            type="submit"
                            disabled={loading}
                            className="erp-btn erp-btn-primary w-full min-h-[40px]"
                        >
                            {loading ? 'Signing in…' : (
                                <>
                                    <span>Sign In</span>
                                    <ArrowRight className="h-4 w-4" />
                                </>
                            )}
                        </button>
                    </form>

                    <div className="relative">
                        <div className="absolute inset-0 flex items-center">
                            <div className="w-full border-t border-rule" />
                        </div>
                        <div className="relative flex justify-center text-xs">
                            <span className="px-3 bg-paper text-muted-ink">or</span>
                        </div>
                    </div>

                    <button
                        type="button"
                        onClick={handleMicrosoftLogin}
                        className="erp-btn erp-btn-secondary w-full min-h-[40px]"
                    >
                        <MicrosoftIcon />
                        <span>Sign in with Microsoft</span>
                    </button>

                    <p className="text-center text-xs text-muted-ink pt-2">
                        Protected by role-based access control and audit logging.
                    </p>
                </div>
            </div>
        </div>
    );
};

export default LoginPage;
