import React from 'react';
import { NavLink } from 'react-router-dom';
import {
    LayoutDashboard,
    Clock,
    Briefcase,
    CheckSquare,
    Users,
    UserCheck,
    FileCheck,
    BarChart3,
    Receipt,
    Settings,
    DollarSign,
    Calendar
} from 'lucide-react';
import { cn } from '../../lib/utils';
import RoleSwitcher from './RoleSwitcher';

const Sidebar: React.FC = () => {
    const navItems = [
        { name: 'Dashboard', path: '/admin/dashboard', icon: LayoutDashboard },
        { name: 'Time Tracker', path: '/admin/timesheets', icon: Clock },
        { name: 'Projects', path: '/admin/projects', icon: Briefcase },
        { name: 'Tasks / Categories', path: '/admin/tasks', icon: CheckSquare },
        { name: 'Clients', path: '/admin/clients', icon: Users },
        { name: 'Team / Employees', path: '/admin/team', icon: UserCheck },
        { name: 'Approvals', path: '/admin/approvals', icon: FileCheck },
        { name: 'Reports', path: '/admin/reports', icon: BarChart3 },
        { name: 'Invoices / Billing', path: '/admin/billing/invoices', icon: Receipt },
        { name: 'Payroll / Costing', path: '/admin/payroll', icon: DollarSign },
        { name: 'Team Availability', path: '/admin/availability', icon: Calendar },
        { name: 'Settings', path: '/admin/settings', icon: Settings },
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
                        <span className="text-[10px] font-semibold text-blue-200/70 uppercase tracking-widest">Admin Console</span>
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

            <RoleSwitcher currentMode="ADMIN" />
        </aside>
    );
};

export default Sidebar;
