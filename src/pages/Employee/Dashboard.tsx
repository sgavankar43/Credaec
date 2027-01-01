import React from 'react';
import { Link } from 'react-router-dom';
import { FolderOpen, Play } from 'lucide-react';
import TimerBanner from '../../components/employee/dashboard/TimerBanner';
import KPIStats from '../../components/employee/dashboard/KPIStats';
import RecentEntries from '../../components/employee/dashboard/RecentEntries';
import { MyProjectsCard, NotificationsCard } from '../../components/employee/dashboard/RightSidebarComponents';
import { CompanyCalendar } from '../../components/calendar/CompanyCalendar';
import { useAuth } from '../../hooks/useAuth';

const EmployeeDashboard: React.FC = () => {
    const { user } = useAuth();

    return (
        <div className="erp-page">
            <div className="erp-page-header">
                <div>
                    <h1 className="erp-page-title">Welcome back, {user?.name?.split(' ')[0] || 'Engineer'}</h1>
                    <p className="erp-page-subtitle">
                        Track your assigned baseline deliverables, last-minute change requests, and live timer activity.
                    </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    <Link to="/employee/projects" className="erp-btn erp-btn-secondary">
                        <FolderOpen className="w-4 h-4" />
                        My Projects
                    </Link>
                    <Link to="/employee/timer" className="erp-btn erp-btn-primary">
                        <Play className="w-4 h-4" />
                        Live Timer
                    </Link>
                </div>
            </div>

            <TimerBanner />

            <KPIStats />

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <div className="lg:col-span-2 space-y-6">
                    <RecentEntries />
                </div>
                <div className="space-y-6">
                    <MyProjectsCard />
                    <NotificationsCard />
                </div>
            </div>

            <CompanyCalendar compact readOnly />
        </div>
    );
};

export default EmployeeDashboard;
