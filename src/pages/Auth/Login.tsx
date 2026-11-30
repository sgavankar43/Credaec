import React, { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { Lock, Mail, ArrowRight, Clock, BarChart3, CheckCircle2 } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';

const MicrosoftIcon = () => (
    <svg className="h-5 w-5" viewBox="0 0 23 23" xmlns="http://www.w3.org/2000/svg">
        <path fill="#f35022" d="M1 1h10v10H1z" />
        <path fill="#81bc06" d="M12 1h10v10H12z" />
        <path fill="#05a6f0" d="M1 12h10v10H1z" />
        <path fill="#ffba08" d="M12 12h10v10H12z" />
    </svg>
);

const StatItem = ({ value, label }: { value: string; label: string }) => (
    <div className="text-center">
        <div className="text-2xl font-bold text-white">{value}</div>
        <div className="text-xs text-white/60 mt-0.5">{label}</div>
    </div>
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
        <div className="min-h-screen flex">
            {/* Left Panel - Brand with Background Image */}
            <div className="hidden lg:flex lg:w-[55%] relative overflow-hidden flex-col justify-between">
                {/* Background Image */}
                <div
                    className="absolute inset-0 bg-cover bg-center bg-no-repeat"
                    style={{ backgroundImage: 'url(/team-bg.png)' }}
                />
                {/* Gradient overlay: light tint at top → solid dark at bottom */}
                <div className="absolute inset-0 bg-gradient-to-b from-[#001f3f]/40 via-[#001f3f]/60 to-[#001f3f]/98" />

                {/* Logo - top left, image visible behind */}
                <div className="relative z-10 p-8 xl:p-10">
                    <div className="bg-white rounded-xl px-4 py-3 shadow-lg w-fit">
                        <img
                            src="/credence-logo.png"
                            alt="Credence AEC Innovations"
                            className="h-12 w-auto"
                        />
                    </div>
                </div>

                {/* Content - anchored to bottom where gradient is darkest */}
                <div className="relative z-10 p-8 xl:p-10 space-y-6">
                    <div className="space-y-3">
                        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#F7941D]/20 border border-[#F7941D]/30">
                            <div className="w-1.5 h-1.5 rounded-full bg-[#F7941D]" />
                            <span className="text-xs font-medium text-[#FFA940]">Built for AEC professionals</span>
                        </div>
                        <h2 className="text-3xl xl:text-4xl font-bold text-white leading-tight drop-shadow-lg">
                            Track every hour.<br />
                            <span className="text-[#F7941D]">Deliver every project.</span>
                        </h2>
                        <p className="text-sm text-white/80 leading-relaxed drop-shadow-md">
                            Time tracking platform for architecture, engineering &amp; construction firms. Monitor budgets, track hours, and generate reports.
                        </p>
                    </div>

                    {/* Feature Highlights */}
                    <div className="grid grid-cols-3 gap-4 pt-4 border-t border-white/15">
                        <div className="flex items-start gap-2.5">
                            <div className="p-1.5 rounded-md bg-white/10 shrink-0">
                                <Clock className="h-4 w-4 text-[#F7941D]" />
                            </div>
                            <div>
                                <div className="text-xs font-semibold text-white drop-shadow">Time Tracking</div>
                                <div className="text-[10px] text-white/60 mt-0.5">Timer &amp; manual entry</div>
                            </div>
                        </div>
                        <div className="flex items-start gap-2.5">
                            <div className="p-1.5 rounded-md bg-white/10 shrink-0">
                                <BarChart3 className="h-4 w-4 text-[#F7941D]" />
                            </div>
                            <div>
                                <div className="text-xs font-semibold text-white drop-shadow">Project Reports</div>
                                <div className="text-[10px] text-white/60 mt-0.5">Budget vs actuals</div>
                            </div>
                        </div>
                        <div className="flex items-start gap-2.5">
                            <div className="p-1.5 rounded-md bg-white/10 shrink-0">
                                <CheckCircle2 className="h-4 w-4 text-[#F7941D]" />
                            </div>
                            <div>
                                <div className="text-xs font-semibold text-white drop-shadow">Task Management</div>
                                <div className="text-[10px] text-white/60 mt-0.5">Assign &amp; track</div>
                            </div>
                        </div>
                    </div>

                    {/* Stats */}
                    <div className="flex items-center justify-between pt-4 border-t border-white/15">
                        <StatItem value="100%" label="Billable accuracy" />
                        <div className="w-px h-8 bg-white/15" />
                        <StatItem value="Real-time" label="Project visibility" />
                        <div className="w-px h-8 bg-white/15" />
                        <StatItem value="Automated" label="Client reports" />
                    </div>

                    {/* Bottom */}
                    <div className="flex items-center justify-between pt-2">
                        <div className="text-[10px] text-white/40">
                            &copy; {new Date().getFullYear()} Credence AEC Innovations Pvt Ltd
                        </div>
                        <div className="text-[10px] text-white/40">
                            Complete Design Excellence
                        </div>
                    </div>
                </div>
            </div>

            {/* Right Panel - Login Form */}
            <div className="w-full lg:w-[45%] flex items-center justify-center p-6 sm:p-12 bg-white">
                <div className="w-full max-w-sm space-y-8">
                    {/* Mobile Logo */}
                    <div className="lg:hidden flex justify-center mb-4">
                        <div className="bg-slate-50 rounded-xl p-3">
                            <img src="/credence-logo.png" alt="Credence AEC Innovations" className="h-12 w-auto" />
                        </div>
                    </div>

                    {/* Header */}
                    <div className="space-y-1">
                        <h2 className="text-2xl font-bold text-slate-900 tracking-tight">Welcome back</h2>
                        <p className="text-sm text-slate-500">Sign in to your account to continue</p>
                    </div>

                    {/* Form */}
                    <form onSubmit={handleLogin} className="space-y-4">
                        <div>
                            <label className="block text-sm font-medium text-slate-700 mb-1.5">Email address</label>
                            <div className="relative">
                                <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4.5 w-4.5 text-slate-400" />
                                <input
                                    type="email"
                                    required
                                    value={email}
                                    onChange={(e) => setEmail(e.target.value)}
                                    className="w-full pl-11 pr-4 py-3 bg-slate-50 rounded-lg border border-slate-200 focus:border-[#0066B3] focus:ring-2 focus:ring-[#0066B3]/10 transition-all outline-none text-slate-900 placeholder:text-slate-400"
                                    placeholder="name@credaec.in"
                                />
                            </div>
                        </div>

                        <div>
                            <div className="flex items-center justify-between mb-1.5">
                                <label className="block text-sm font-medium text-slate-700">Password</label>
                                <Link
                                    to="/forgot-password"
                                    className="text-xs text-[#0066B3] hover:text-[#003D7A] font-medium transition-colors"
                                >
                                    Forgot password?
                                </Link>
                            </div>
                            <div className="relative">
                                <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4.5 w-4.5 text-slate-400" />
                                <input
                                    type="password"
                                    required
                                    value={password}
                                    onChange={(e) => setPassword(e.target.value)}
                                    className="w-full pl-11 pr-4 py-3 bg-slate-50 rounded-lg border border-slate-200 focus:border-[#0066B3] focus:ring-2 focus:ring-[#0066B3]/10 transition-all outline-none text-slate-900 placeholder:text-slate-400"
                                    placeholder="Enter your password"
                                />
                            </div>
                        </div>

                        <button
                            type="submit"
                            disabled={loading}
                            className="w-full bg-[#0066B3] hover:bg-[#003D7A] text-white py-3 rounded-lg font-semibold shadow-sm focus:ring-2 focus:ring-[#0066B3]/20 transition-all flex items-center justify-center disabled:opacity-50 disabled:cursor-not-allowed group"
                        >
                            {loading ? (
                                <span className="inline-block animate-spin rounded-full h-5 w-5 border-b-2 border-white"></span>
                            ) : (
                                <>
                                    Sign In
                                    <ArrowRight className="ml-2 h-4 w-4 group-hover:translate-x-0.5 transition-transform" />
                                </>
                            )}
                        </button>
                    </form>

                    {/* Divider */}
                    <div className="relative">
                        <div className="absolute inset-0 flex items-center">
                            <div className="w-full border-t border-slate-200"></div>
                        </div>
                        <div className="relative flex justify-center text-xs">
                            <span className="px-3 bg-white text-slate-400 font-medium">or</span>
                        </div>
                    </div>

                    {/* Microsoft SSO */}
                    <button
                        onClick={handleMicrosoftLogin}
                        className="w-full flex items-center justify-center gap-2.5 px-4 py-3 border border-slate-200 rounded-lg bg-white hover:bg-slate-50 text-sm font-medium text-slate-700 transition-all"
                    >
                        <MicrosoftIcon />
                        Sign in with Microsoft
                    </button>

                    {/* Footer */}
                    <p className="text-center text-xs text-slate-400 pt-4">
                        Protected by enterprise-grade security
                    </p>
                </div>
            </div>
        </div>
    );
};

export default LoginPage;
