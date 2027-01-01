import React from 'react';
import { NavLink } from 'react-router-dom';
import { CalendarDays, FolderOpen, LayoutDashboard, Timer, X } from 'lucide-react';
import { cn } from '../../lib/utils';
import { useAuth } from '../../hooks/useAuth';
import { useLanguage } from '../../hooks/useLanguage';
import RoleSwitcher from './RoleSwitcher';

interface EmployeeSidebarProps {
    mobileOpen?: boolean;
    onClose?: () => void;
}

const EmployeeSidebar: React.FC<EmployeeSidebarProps> = ({ mobileOpen = false, onClose }) => {
    const { user } = useAuth();
    const { t } = useLanguage();

    const navItems = [
        { name: t('My Dashboard', 'My Dashboard'), path: '/employee/dashboard', icon: LayoutDashboard },
        { name: t('My Projects', 'My Projects'), path: '/employee/projects', icon: FolderOpen },
        { name: t('Live Timer', 'Live Timer'), path: '/employee/timer', icon: Timer },
        { name: t('Calendar', 'Calendar'), path: '/employee/calendar', icon: CalendarDays },
    ];

    const railContent = (
        <aside className="w-60 h-full bg-rail text-rail-muted flex flex-col border-r border-rail-rule shrink-0">
            <div className="h-14 flex items-center justify-between px-4 border-b border-rail-rule shrink-0">
                <div className="flex items-center gap-2.5 min-w-0">
                    <div className="h-8 w-8 rounded-input bg-paper flex items-center justify-center shrink-0 p-1">
                        <img
                            src="/credence-logo.png"
                            alt="Credence"
                            width="32"
                            height="32"
                            className="h-6 w-6 object-contain"
                        />
                    </div>
                    <div className="leading-tight min-w-0">
                        <span className="text-sm font-semibold text-rail-ink block truncate">Credence</span>
                        <span className="text-xs text-rail-muted block truncate">Employee Portal</span>
                    </div>
                </div>
                {onClose && (
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label="Close navigation"
                        className="lg:hidden p-1.5 rounded-input text-rail-muted hover:text-rail-ink hover:bg-rail-hover transition-colors"
                    >
                        <X className="h-4 w-4" />
                    </button>
                )}
            </div>

            <div className="px-4 py-3 border-b border-rail-rule">
                <div className="flex items-center gap-2.5 min-w-0">
                    <div className="h-8 w-8 rounded-input bg-signal text-signal-ink flex items-center justify-center font-semibold text-xs shrink-0">
                        {user?.avatarInitials}
                    </div>
                    <div className="min-w-0">
                        <div className="text-sm font-medium text-rail-ink truncate">{user?.name}</div>
                        <div className="text-xs text-rail-muted truncate">
                            {user?.employeeCode ? `${user.employeeCode} ` : ''}
                            {user?.designation || ''}
                        </div>
                    </div>
                </div>
            </div>

            <nav aria-label="Employee navigation" className="flex-1 py-3 px-2.5 space-y-0.5 overflow-y-auto">
                {navItems.map(item => (
                    <NavLink
                        key={item.path}
                        to={item.path}
                        onClick={onClose}
                        className={({ isActive }) =>
                            cn(
                                'flex items-center px-3 py-2 rounded-input text-sm font-medium transition-colors border-l-2',
                                isActive
                                    ? 'bg-rail-active text-rail-ink border-signal'
                                    : 'border-transparent text-rail-muted hover:bg-rail-hover hover:text-rail-ink',
                            )
                        }
                    >
                        <item.icon className="h-4 w-4 mr-2.5 shrink-0 opacity-85" />
                        <span className="truncate">{item.name}</span>
                    </NavLink>
                ))}
            </nav>

            <RoleSwitcher currentMode="EMPLOYEE" />
        </aside>
    );

    return (
        <>
            <div className="hidden lg:flex h-full shrink-0">{railContent}</div>
            {mobileOpen && (
                <div className="fixed inset-0 z-[var(--z-modal)] flex lg:hidden">
                    <div className="fixed inset-0 bg-[var(--color-backdrop)]" onClick={onClose} />
                    <div className="relative z-10 h-full">{railContent}</div>
                </div>
            )}
        </>
    );
};

export default EmployeeSidebar;
