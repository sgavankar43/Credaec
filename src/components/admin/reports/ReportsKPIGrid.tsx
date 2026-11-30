import React, { useState, useEffect } from 'react';
import { Clock, TrendingUp, Briefcase, DollarSign, PieChart, Layers, FileCheck, Users } from 'lucide-react';
import KPICard from '../../dashboard/KPICard';
import { formatHoursDecimal, formatMoney } from '../../../services/reportData';
import type { ReportDataset, ReportTabId } from '../../../services/reportData';
import { apiClient } from '../../../services/apiClient';

interface ReportsKPIGridProps {
    reportType: ReportTabId;
    dataset: ReportDataset;
}

const pctChange = (current: number, previous: number): { trend?: string; trendUp?: boolean } => {
    if (previous <= 0) return current > 0 ? { trend: 'new', trendUp: true } : {};
    const pct = Math.round(((current - previous) / previous) * 100);
    if (pct === 0) return {};
    return { trend: `${Math.abs(pct)}%`, trendUp: pct > 0 };
};

const ReportsKPIGrid: React.FC<ReportsKPIGridProps> = ({ reportType, dataset }) => {
    const { totals, prevTotals, finance, rangeLabel } = dataset;
    const [totalCategories, setTotalCategories] = useState(0);

    useEffect(() => {
        apiClient.get<{ id: string }[]>('/categories').then(cats => setTotalCategories(cats.length)).catch(() => {});
    }, []);

    const renderProductivityKPIs = () => (
        <>
            <KPICard
                title="Total Hours"
                value={formatHoursDecimal(totals.totalMinutes)}
                subValue={rangeLabel}
                icon={Clock}
                {...pctChange(totals.totalMinutes, prevTotals.totalMinutes)}
            />
            <KPICard
                title="Billable Hours"
                value={formatHoursDecimal(totals.billableMinutes)}
                subValue={`${totals.utilization}% of total`}
                icon={DollarSign}
                {...pctChange(totals.billableMinutes, prevTotals.billableMinutes)}
                className="border-l-4 border-l-emerald-500"
            />
            <KPICard
                title="Non-Billable"
                value={formatHoursDecimal(totals.nonBillableMinutes)}
                subValue="Internal / Meetings"
                icon={PieChart}
                {...pctChange(totals.nonBillableMinutes, prevTotals.nonBillableMinutes)}
            />
            <KPICard
                title="Employees Logging Time"
                value={totals.employeeCount}
                subValue={`${totals.entryCount} ${totals.entryCount === 1 ? 'entry' : 'entries'}`}
                icon={Users}
                {...pctChange(totals.entryCount, prevTotals.entryCount)}
            />
        </>
    );

    const renderProjectKPIs = () => {
        const usdRevenue = dataset.projects.filter(p => p.currency === 'USD').reduce((s, p) => s + p.rangeRevenue, 0);
        const inrRevenue = dataset.projects.filter(p => p.currency === 'INR').reduce((s, p) => s + p.rangeRevenue, 0);
        const estHours = dataset.projects.reduce((s, p) => s + p.estimatedHours, 0);
        const usedHours = dataset.projects.reduce((s, p) => s + p.usedHours, 0);
        return (
            <>
                <KPICard
                    title="Projects with Time"
                    value={dataset.projects.length}
                    subValue={`of ${finance.totalProjects} total`}
                    icon={Briefcase}
                />
                <KPICard
                    title="Hours in Period"
                    value={formatHoursDecimal(totals.totalMinutes)}
                    subValue={`${totals.projectCount} ${totals.projectCount === 1 ? 'project' : 'projects'}`}
                    icon={Clock}
                    {...pctChange(totals.totalMinutes, prevTotals.totalMinutes)}
                />
                <KPICard
                    title="Billable Hours"
                    value={formatHoursDecimal(totals.billableMinutes)}
                    subValue={`${totals.utilization}% of total`}
                    icon={TrendingUp}
                    {...pctChange(totals.billableMinutes, prevTotals.billableMinutes)}
                />
                <KPICard
                    title="Revenue in Period"
                    value={formatMoney(usdRevenue, 'USD')}
                    subValue={inrRevenue > 0 ? `+ ${formatMoney(inrRevenue, 'INR')} INR` : 'Billable hours × rate'}
                    icon={DollarSign}
                />
                <KPICard
                    title="Est. Hours (tracked projects)"
                    value={estHours.toLocaleString()}
                    subValue={`${usedHours.toLocaleString()}h used to date`}
                    icon={Layers}
                />
            </>
        );
    };

    const renderClientKPIs = () => (
        <>
            <KPICard
                title="Active Clients"
                value={finance.activeClients}
                subValue={`of ${finance.totalClients} total`}
                icon={Briefcase}
            />
            <KPICard
                title="Invoiced (USD)"
                value={formatMoney(finance.usdInvoiced, 'USD')}
                subValue="All time"
                icon={DollarSign}
            />
            <KPICard
                title="Outstanding (USD)"
                value={formatMoney(finance.usdOutstanding, 'USD')}
                subValue="Sent + partially paid"
                icon={PieChart}
                className="border-l-4 border-l-amber-500"
            />
            <KPICard
                title="Invoiced (INR)"
                value={formatMoney(finance.inrInvoiced, 'INR')}
                subValue={finance.inrOutstanding > 0 ? `${formatMoney(finance.inrOutstanding, 'INR')} outstanding` : 'Fully paid'}
                icon={DollarSign}
            />
        </>
    );

    const renderCategoryKPIs = () => {
        const top = dataset.categories[0];
        const topShare = top && totals.totalMinutes > 0 ? Math.round((top.totalMinutes / totals.totalMinutes) * 100) : 0;
        return (
            <>
                <KPICard
                    title="Active Categories"
                    value={totals.categoryCount}
                    subValue={`of ${totalCategories} defined`}
                    icon={Layers}
                />
                <KPICard
                    title="Top Category"
                    value={top ? top.name : '-'}
                    subValue={top ? `${topShare}% of hours` : 'No data'}
                    icon={Clock}
                />
                <KPICard
                    title="Billable Hours"
                    value={formatHoursDecimal(totals.billableMinutes)}
                    subValue={`${totals.utilization}% of logged time`}
                    icon={DollarSign}
                    {...pctChange(totals.billableMinutes, prevTotals.billableMinutes)}
                />
                <KPICard
                    title="Total Hours"
                    value={formatHoursDecimal(totals.totalMinutes)}
                    subValue={`${totals.entryCount} ${totals.entryCount === 1 ? 'entry' : 'entries'}`}
                    icon={TrendingUp}
                    {...pctChange(totals.totalMinutes, prevTotals.totalMinutes)}
                />
            </>
        );
    };

    const renderApprovalKPIs = () => {
        const pending = dataset.approvals.filter(a => a.status === 'SUBMITTED').length;
        const approved = dataset.approvals.filter(a => a.status === 'APPROVED' || a.status === 'LOCKED').length;
        const rejected = dataset.approvals.filter(a => a.status === 'REJECTED').length;
        const draft = dataset.approvals.filter(a => a.status === 'DRAFT').length;
        return (
            <>
                <KPICard
                    title="Pending Approval"
                    value={pending}
                    subValue="Action required"
                    icon={Clock}
                    className="border-l-4 border-l-amber-500"
                />
                <KPICard
                    title="Approved"
                    value={approved}
                    subValue={rangeLabel}
                    icon={FileCheck}
                    trendUp={true}
                />
                <KPICard
                    title="Rejected"
                    value={rejected}
                    subValue="Needs correction"
                    icon={PieChart}
                    className={rejected > 0 ? 'border-l-4 border-l-red-500' : undefined}
                />
                <KPICard
                    title="Not Submitted"
                    value={draft}
                    subValue="Draft entries only"
                    icon={TrendingUp}
                />
            </>
        );
    };

    const renderContent = () => {
        switch (reportType) {
            case 'projects': return renderProjectKPIs();
            case 'clients': return renderClientKPIs();
            case 'categories': return renderCategoryKPIs();
            case 'approvals': return renderApprovalKPIs();
            case 'productivity':
            default: return renderProductivityKPIs();
        }
    };

    return (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
            {renderContent()}
        </div>
    );
};

export default ReportsKPIGrid;
