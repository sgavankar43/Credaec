import React from 'react';
import { useAuth } from '../../hooks/useAuth';
import { ArrowLeftRight, ShieldCheck, UserCircle } from 'lucide-react';

interface RoleSwitcherProps {
    currentMode: 'ADMIN' | 'EMPLOYEE';
}

const RoleSwitcher: React.FC<RoleSwitcherProps> = ({ currentMode }) => {
    const { user } = useAuth();

    if (!user) return null;

    const isAdminView = currentMode === 'ADMIN';

    if (user.role !== 'ADMIN') {
        return null;
    }

    const handleSwitch = () => {
        const targetUrl = isAdminView ? '/employee/dashboard' : '/admin/dashboard';
        window.location.href = targetUrl;
    };

    return (
        <div className="px-4 py-3.5 border-t border-white/10 bg-[#002D5A]">
            <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                    <div className={`p-1.5 rounded-md ${isAdminView
                        ? 'bg-indigo-400/25 text-indigo-300'
                        : 'bg-emerald-400/25 text-emerald-300'
                        }`}>
                        {isAdminView ? <ShieldCheck className="w-4 h-4" /> : <UserCircle className="w-4 h-4" />}
                    </div>
                    <p className="text-[11px] uppercase tracking-wider font-bold text-blue-100">
                        {isAdminView ? 'Admin Console' : 'Employee Portal'}
                    </p>
                </div>
                <button
                    onClick={handleSwitch}
                    className="text-xs font-semibold text-white bg-white/15 hover:bg-white/25 py-1.5 px-3.5 rounded-md flex items-center gap-1.5 transition-all border border-white/10"
                >
                    <ArrowLeftRight className="w-3.5 h-3.5" />
                    Switch
                </button>
            </div>
        </div>
    );
};

export default RoleSwitcher;
