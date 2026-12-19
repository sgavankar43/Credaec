import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { ArrowLeftRight, ShieldCheck, UserCircle } from 'lucide-react';

interface RoleSwitcherProps {
    currentMode: 'ADMIN' | 'EMPLOYEE';
}

const RoleSwitcher: React.FC<RoleSwitcherProps> = ({ currentMode }) => {
    const { user } = useAuth();
    const navigate = useNavigate();

    if (!user) return null;

    const isAdminView = currentMode === 'ADMIN';

    if (user.role !== 'ADMIN') {
        return null;
    }

    const handleSwitch = () => {
        const targetUrl = isAdminView ? '/employee/dashboard' : '/admin/dashboard';
        navigate(targetUrl);
    };

    return (
        <div className="px-3 py-3 border-t border-rail-rule bg-rail-2">
            <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                    <div className="p-1.5 rounded-input bg-rail-hover text-signal shrink-0">
                        {isAdminView ? <ShieldCheck className="w-4 h-4" /> : <UserCircle className="w-4 h-4" />}
                    </div>
                    <p className="text-xs font-medium text-rail-ink truncate">
                        {isAdminView ? 'Admin console' : 'Employee portal'}
                    </p>
                </div>
                <button
                    type="button"
                    onClick={handleSwitch}
                    className="text-xs font-medium text-rail-ink bg-rail-hover hover:bg-rail-active py-1.5 px-2.5 rounded-input flex items-center gap-1.5 transition-colors border border-rail-rule shrink-0"
                >
                    <ArrowLeftRight className="w-3.5 h-3.5" />
                    Switch
                </button>
            </div>
        </div>
    );
};

export default RoleSwitcher;
