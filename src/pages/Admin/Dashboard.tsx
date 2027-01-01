import React from 'react';
import { Link } from 'react-router-dom';
import { BarChart3, Plus } from 'lucide-react';
import StatsGrid from '../../components/dashboard/StatsGrid';
import HoursTrendChart from '../../components/dashboard/HoursTrendChart';
import LiveStatusTable from '../../components/dashboard/LiveStatusTable';
import ActiveProjectsTable from '../../components/dashboard/ActiveProjectsTable';
import { CompanyCalendar } from '../../components/calendar/CompanyCalendar';

const AdminDashboard: React.FC = () => {
    return (
        <div className="erp-page">
            <div className="erp-page-header">
                <div>
                    <h1 className="erp-page-title">Admin Executive Dashboard</h1>
                    <p className="erp-page-subtitle">
                        Locked FX contract revenue, fixed project payouts, change-order activity, and live team tracking.
                    </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    <Link to="/admin/audits" className="erp-btn erp-btn-secondary">
                        <BarChart3 className="w-4 h-4" />
                        6-Month Audits
                    </Link>
                    <Link to="/admin/projects/new" className="erp-btn erp-btn-primary">
                        <Plus className="w-4 h-4" />
                        Setup Project
                    </Link>
                </div>
            </div>

            <StatsGrid />

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <HoursTrendChart />
                <LiveStatusTable />
            </div>

            <ActiveProjectsTable />

            <CompanyCalendar compact />
        </div>
    );
};

export default AdminDashboard;
