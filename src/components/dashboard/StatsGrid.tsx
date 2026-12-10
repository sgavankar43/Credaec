import React, { useCallback, useEffect, useState } from 'react';
import { formatCurrency } from '../../lib/currency';
import { pmsService } from '../../services/pmsService';
import { authService } from '../../services/authService';

const StatsGrid: React.FC = () => {
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState(false);
    const [stats, setStats] = useState({
        totalRevenue: 0,
        totalPayouts: 0,
        netProfit: 0,
        marginPercent: 0,
        activeProjects: 0,
        totalProjects: 0,
        totalCRs: 0,
        totalHours: 0,
        crHours: 0,
        activeEmployees: 0,
    });

    const calculateStats = useCallback(async () => {
        try {
            const [projects, logs, users] = await Promise.all([
                pmsService.listAdminProjects(),
                pmsService.listTimeLogs(),
                authService.getUsers({ role: 'EMPLOYEE' }),
            ]);

            const totalRevenue = projects.reduce(
                (acc, p) => acc + Number(p.totalRevenueBase ?? p.baseRevenueLocked ?? 0),
                0,
            );
            const totalPayouts = projects.reduce((acc, p) => acc + Number(p.totalPayouts || 0), 0);
            const netProfit = totalRevenue - totalPayouts;
            const marginPercent = totalRevenue > 0 ? (netProfit / totalRevenue) * 100 : 0;
            const activeProjects = projects.filter(p => p.status === 'ACTIVE').length;
            const totalCRs = projects.reduce((acc, p) => acc + Number(p.crCount || 0), 0);

            const totalHours = logs.reduce((acc, l) => acc + Number(l.hoursLogged || 0), 0);
            const crHours = logs
                .filter(l => l.workType === 'CHANGE_REQUEST')
                .reduce((acc, l) => acc + Number(l.hoursLogged || 0), 0);

            const activeEmployees = users.filter(u => u.isActive !== false).length;

            setStats({
                totalRevenue,
                totalPayouts,
                netProfit,
                marginPercent,
                activeProjects,
                totalProjects: projects.length,
                totalCRs,
                totalHours,
                crHours,
                activeEmployees,
            });
            setLoadError(false);
        } catch {
            setLoadError(true);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        calculateStats();
        const interval = setInterval(calculateStats, 10000);
        return () => clearInterval(interval);
    }, [calculateStats]);

    if (loading) {
        return <div className="erp-panel p-6 text-sm text-muted-ink">Loading organization financial ledger…</div>;
    }

    if (loadError) {
        return <div className="erp-panel p-6 text-sm text-error">Unable to load organization summary metrics.</div>;
    }

    return (
        <div className="erp-ledger">
            <div className="erp-ledger-cell">
                <span className="erp-ledger-label">Locked + CR Revenue</span>
                <div className="erp-ledger-value text-ink">{formatCurrency(stats.totalRevenue, 'INR', 0)}</div>
                <span className="text-xs text-muted-ink">
                    {stats.activeProjects} active of {stats.totalProjects} projects ({stats.totalCRs} CRs)
                </span>
            </div>
            <div className="erp-ledger-cell">
                <span className="erp-ledger-label">Committed Team Payouts</span>
                <div className="erp-ledger-value text-ink">{formatCurrency(stats.totalPayouts, 'INR', 0)}</div>
                <span className="text-xs text-muted-ink">{stats.activeEmployees} active delivery engineers</span>
            </div>
            <div className="erp-ledger-cell">
                <span className="erp-ledger-label">Portfolio Net Profit</span>
                <div className={`erp-ledger-value ${stats.netProfit >= 0 ? 'text-success' : 'text-error'}`}>
                    {formatCurrency(stats.netProfit, 'INR', 0)}
                </div>
                <span className="text-xs text-muted-ink">{stats.marginPercent.toFixed(1)}% weighted gross margin</span>
            </div>
            <div className="erp-ledger-cell">
                <span className="erp-ledger-label">Total Hours Tracked</span>
                <div className="erp-ledger-value text-ink">{stats.totalHours.toFixed(1)}h</div>
                <span className="text-xs text-muted-ink">
                    {(stats.totalHours - stats.crHours).toFixed(1)}h baseline + {stats.crHours.toFixed(1)}h CR
                </span>
            </div>
        </div>
    );
};

export default StatsGrid;
