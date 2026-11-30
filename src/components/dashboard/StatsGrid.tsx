import React, { useEffect, useState } from 'react';
import KPICard from './KPICard';
import { Clock, AlertTriangle, DollarSign, Zap, PieChart, Briefcase, TrendingUp, AlertCircle } from 'lucide-react';
import { apiClient } from '../../services/apiClient';
import { startOfMonth, endOfMonth, isWithinInterval, parseISO } from 'date-fns';
import { durationToSeconds, formatHoursFromSeconds } from '../../lib/duration';
import type { Project, TimeEntry, User } from '../../types/schema';

const StatsGrid: React.FC = () => {
    const [stats, setStats] = useState({
        totalHours: '0.00',
        billablePercentage: 0,
        billableHours: '0.00',
        pendingApprovals: 0,
        totalRevenue: 0,
        totalCost: 0,
        activeProjects: 0,
        overBudgetCount: 0,
        avgHoursPerEmployee: '0.00',
        activeEmployees: 0
    });

    useEffect(() => {
        const calculateStats = async () => {
            const [projects, entries, users] = await Promise.all([
                apiClient.get<Project[]>('/projects'),
                apiClient.get<TimeEntry[]>('/entries'),
                apiClient.get<User[]>('/users'),
            ]);

            // 1. Time Stats (Current Month)
            const now = new Date();
            const monthStart = startOfMonth(now);
            const monthEnd = endOfMonth(now);

            let monthTotalSeconds = 0;
            let monthBillableSeconds = 0;
            let totalCostVal = 0;

            entries.forEach(entry => {
                const entryDate = parseISO(entry.date);
                if (isWithinInterval(entryDate, { start: monthStart, end: monthEnd })) {
                    const seconds = durationToSeconds(entry);
                    monthTotalSeconds += seconds;
                    if (entry.isBillable) {
                        monthBillableSeconds += seconds;
                    }

                    // Cost Calculation — exact seconds, rounded to cents once.
                    const user = users.find(u => u.id === entry.userId);
                    const costRate = user?.hourlyCostRate || 0;
                    totalCostVal += (seconds / 3600) * costRate;
                }
            });

            const totalHours = formatHoursFromSeconds(monthTotalSeconds);
            const billableHours = formatHoursFromSeconds(monthBillableSeconds);
            const billablePercentage = monthTotalSeconds > 0
                ? Math.round((monthBillableSeconds / monthTotalSeconds) * 100)
                : 0;

            // 2. Project Stats
            const activeProjs = projects.filter(p => p.status === 'ACTIVE');
            const totalProjectValue = activeProjs.reduce((acc, p) => acc + (p.budgetAmount || 0), 0);

            // 3. Approvals
            const pendingParams = entries.filter(e => e.status === 'SUBMITTED').length;

            // 4. Over Budget Calculation
            let overBudget = 0;
            activeProjs.forEach(proj => {
                const projEntries = entries.filter(e => e.projectId === proj.id && e.isBillable);
                const usedSeconds = projEntries.reduce((acc, e) => acc + durationToSeconds(e), 0);
                if (proj.estimatedHours > 0 && usedSeconds > proj.estimatedHours * 3600) {
                    overBudget++;
                }
            });

            const activeEmployees = users.filter(u => u.role === 'EMPLOYEE' && u.status === 'ACTIVE').length;
            const avgHoursPerEmployee = activeEmployees > 0
                ? (monthTotalSeconds / activeEmployees / 3600).toFixed(2)
                : '0.00';

            setStats({
                totalHours,
                billablePercentage,
                billableHours,
                pendingApprovals: pendingParams,
                totalRevenue: totalProjectValue,
                totalCost: Math.round(totalCostVal * 100) / 100,
                activeProjects: activeProjs.length,
                overBudgetCount: overBudget,
                avgHoursPerEmployee,
                activeEmployees
            });
        };

        calculateStats();
        // Set an interval to refresh stats periodically
        const interval = setInterval(calculateStats, 5000);
        return () => clearInterval(interval);
    }, []);

    return (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            {/* Row 1: Hours & Productivity */}
            <KPICard
                title="Total Hours (Month)"
                value={`${stats.totalHours}h`}
                trend="Live"
                trendUp={true}
                icon={Clock}
            />

            <KPICard
                title="Billable %"
                value={`${stats.billablePercentage}%`}
                subValue={`${stats.billableHours}h Billable`}
                trend="Target: 80%"
                trendUp={stats.billablePercentage >= 80}
                icon={Zap}
            />

            <KPICard
                title="Avg Hours / Employee"
                value={`${stats.avgHoursPerEmployee}h`}
                subValue={`${stats.activeEmployees} active employees`}
                trend="Month to Date"
                trendUp={true}
                icon={TrendingUp}
            />

            <KPICard
                title="Pending Approvals"
                value={stats.pendingApprovals.toString()}
                subValue="Timesheets to review"
                trend={stats.pendingApprovals > 5 ? 'High' : 'Normal'}
                trendUp={false}
                className={stats.pendingApprovals > 0 ? "border-l-4 border-l-amber-500" : ""}
                icon={AlertCircle}
            />

            {/* Row 2: Financials & Projects */}
            <KPICard
                title="Total Project Value"
                value={`$${stats.totalRevenue.toLocaleString()}`}
                subValue="Active Budgets"
                trend="Pipeline"
                trendUp={true}
                icon={DollarSign}
            />

            <KPICard
                title="Total Cost"
                value={`$${stats.totalCost.toLocaleString()}`}
                subValue="Employee Costs (Est)"
                trend="Month to Date"
                trendUp={true}
                icon={PieChart}
            />

            <KPICard
                title="Active Projects"
                value={stats.activeProjects.toString()}
                subValue="Ongoing"
                trend="Live"
                trendUp={true}
                icon={Briefcase}
            />

            <KPICard
                title="Over-Budget Alerts"
                value={stats.overBudgetCount.toString()}
                subValue="Exceeded estimates"
                trend="Critical"
                trendUp={false}
                className={stats.overBudgetCount > 0 ? "border-l-4 border-l-red-500" : ""}
                icon={AlertTriangle}
            />
        </div>
    );
};

export default StatsGrid;
