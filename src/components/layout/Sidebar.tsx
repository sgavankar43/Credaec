import React from 'react';
import { NavLink } from 'react-router-dom';
import {
    BarChart3,
    Briefcase,
    CalendarDays,
    CheckSquare,
    Clock,
    LayoutDashboard,
    Settings,
    Tag,
    UserCheck,
    Users,
    X,
} from 'lucide-react';
import { cn } from '../../lib/utils';
import RoleSwitcher from './RoleSwitcher';

interface SidebarProps {
    mobileOpen?: boolean;
    onClose?: () => void;
}

const Sidebar: React.FC<SidebarProps> = ({ mobileOpen = false, onClose }) => {
    const navItems = [
        { name: 'Dashboard', path: '/admin/dashboard', icon: LayoutDashboard },
        { name: 'Clients', path: '/admin/clients', icon: Users },
        { name: 'Projects', path: '/admin/projects', icon: Briefcase },
        { name: 'Timesheets', path: '/admin/timesheets', icon: Clock },
        { name: 'Approvals', path: '/admin/approvals', icon: CheckSquare },
        { name: 'Task Categories', path: '/admin/categories', icon: Tag },
        { name: 'Team & Onboarding', path: '/admin/team', icon: UserCheck },
        { name: 'Audit Report', path: '/admin/audits', icon: BarChart3 },
        { name: 'Calendar', path: '/admin/calendar', icon: CalendarDays },
        { name: 'Settings', path: '/admin/settings', icon: Settings },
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
                        <span className="text-xs text-rail-muted block truncate">PMS Console</span>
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

            <nav aria-label="Admin navigation" className="flex-1 py-3 px-2.5 space-y-0.5 overflow-y-auto">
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

            <RoleSwitcher currentMode="ADMIN" />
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

export default Sidebar;
