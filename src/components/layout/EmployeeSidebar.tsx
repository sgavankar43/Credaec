import React from 'react';
import { NavLink } from 'react-router-dom';
import {
    LayoutDashboard,
    Timer,
    CalendarCheck,
    FolderOpen,
    BarChart3
} from 'lucide-react';
import { cn } from '../../lib/utils';
import { useAuth } from '../../hooks/useAuth';
import { useLanguage } from '../../hooks/useLanguage';
import RoleSwitcher from './RoleSwitcher';

const EmployeeSidebar: React.FC = () => {
    const { user } = useAuth();
    const { t } = useLanguage();

    const navItems = [
        { name: t('My Dashboard', 'My Dashboard'), path: '/employee/dashboard', icon: LayoutDashboard },
        { name: t('Live Timer', 'Live Timer'), path: '/employee/timer', icon: Timer },
        { name: t('Timesheet', 'Timesheet'), path: '/employee/timesheet', icon: CalendarCheck },
        { name: t('My Projects', 'My Projects'), path: '/employee/projects', icon: FolderOpen },
        { name: t('My Reports', 'My Reports'), path: '/employee/reports', icon: BarChart3 },
    ];

    return (
        <aside className="w-64 bg-[#003D7A] text-blue-100/80 flex flex-col shadow-xl">
            <div className="h-20 flex items-center px-5 border-b border-white/10">
                <div className="flex items-center gap-3">
                    <div className="h-11 w-11 rounded-xl bg-white flex items-center justify-center shadow-md shrink-0">
                        <img src="/credence-logo.png" alt="Credence" className="h-9 w-9 object-contain" />
                    </div>
                    <div className="leading-tight">
                        <span className="text-[15px] font-bold text-white tracking-wide block">Credence Timesheet</span>
                        <span className="text-[10px] font-semibold text-blue-200/70 uppercase tracking-widest">Employee Portal</span>
                    </div>
                </div>
            </div>

            <div className="px-4 py-3.5 border-b border-white/10">
                <div className="flex items-center space-x-3">
                    <div className="h-10 w-10 rounded-full bg-[#F7941D] flex items-center justify-center text-white font-bold text-sm shadow-sm">
                        {user?.avatarInitials}
                    </div>
                    <div>
                        <div className="text-sm font-semibold text-white">{user?.name}</div>
                        <div className="text-xs text-blue-200/60">{user?.designation}</div>
                    </div>
                </div>
            </div>

            <nav className="flex-1 py-4 px-3 space-y-0.5 overflow-y-auto">
                {navItems.map((item) => (
                    <NavLink
                        key={item.path}
                        to={item.path}
                        className={({ isActive }) =>
                            cn(
                                "flex items-center px-3 py-2.5 rounded-lg text-[13px] font-medium transition-all duration-150",
                                isActive
                                    ? "bg-white/15 text-white shadow-sm"
                                    : "hover:bg-white/8 hover:text-white"
                            )
                        }
                    >
                        <item.icon className="h-[18px] w-[18px] mr-3 opacity-70" />
                        {item.name}
                    </NavLink>
                ))}
            </nav>

            <RoleSwitcher currentMode="EMPLOYEE" />
        </aside>
    );
};

export default EmployeeSidebar;
