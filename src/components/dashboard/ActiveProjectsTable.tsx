import React, { useCallback, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { pmsService } from '../../services/pmsService';
import type { Project } from '../../types/schema';
import { formatCurrency } from '../../lib/currency';
import { cn } from '../../lib/utils';
import { useRefreshOnFocus } from '../../hooks/useRefreshOnFocus';

const ActiveProjectsTable: React.FC = () => {
    const navigate = useNavigate();
    const [projects, setProjects] = useState<Project[]>([]);

    const load = useCallback(async () => {
        try {
            const list = await pmsService.listAdminProjects();
            const active = list.filter(p => p.status === 'ACTIVE');
            setProjects(active.slice(0, 6));
        } catch {
            // Keep the most recent data visible while a refresh is unavailable.
        }
    }, []);

    useRefreshOnFocus(load, 60000);

    return (
        <div className="erp-panel overflow-hidden">
            <div className="px-5 py-4 border-b border-rule flex justify-between items-center">
                <div>
                    <h2 className="text-base font-semibold text-ink">Active Projects Snapshot</h2>
                    <p className="text-xs text-muted-ink">Click any row to manage unified team payouts and change orders</p>
                </div>
                <button
                    type="button"
                    onClick={() => navigate('/admin/projects')}
                    className="text-sm text-accent hover:text-accent-hover font-medium transition-colors"
                >
                    View all
                </button>
            </div>

            <div className="overflow-x-auto">
                <table className="erp-table">
                    <thead>
                        <tr>
                            <th>Code &amp; Project</th>
                            <th>Client</th>
                            <th className="text-right">Total Revenue</th>
                            <th className="text-right">Team Payouts</th>
                            <th className="text-right">Net Margin</th>
                            <th className="text-right">Hours Progress</th>
                        </tr>
                    </thead>
                    <tbody>
                        {projects.length === 0 ? (
                            <tr>
                                <td colSpan={6} className="text-center py-8 text-sm text-muted-ink">
                                    No active projects found.
                                </td>
                            </tr>
                        ) : (
                            projects.map(project => {
                                const rev = Number(project.totalRevenueBase ?? 0);
                                const payouts = Number(project.totalPayouts ?? 0);
                                const profit = Number(project.netProfit ?? 0);
                                const margin = Number(project.marginPercent ?? 0);
                                const logged = Number(project.hoursLogged || 0);
                                const pct =
                                    project.estimatedHours > 0
                                        ? Math.round((logged / project.estimatedHours) * 100)
                                        : 0;
                                return (
                                    <tr
                                        key={project.id}
                                        onClick={() => navigate(`/admin/projects/${project.id}`)}
                                        className="cursor-pointer hover:bg-paper-2/60 transition-colors"
                                    >
                                        <td>
                                            <div className="text-xs font-mono text-accent">{project.projectCode}</div>
                                            <div className="font-medium text-ink">{project.title}</div>
                                            <div className="text-[11px] font-mono text-muted-ink">
                                                {project.startDate || 'TBD'} → {project.endDate || 'Ongoing'}
                                            </div>
                                        </td>
                                        <td className="text-ink-2">{project.clientName}</td>
                                        <td className="text-right font-mono tabular-nums text-ink">
                                            {formatCurrency(rev, 'INR', 0)}
                                        </td>
                                        <td className="text-right font-mono tabular-nums text-ink-2">
                                            {formatCurrency(payouts, 'INR', 0)}
                                        </td>
                                        <td className="text-right font-mono tabular-nums">
                                            <div className={`font-semibold ${profit >= 0 ? 'text-success' : 'text-error'}`}>
                                                {formatCurrency(profit, 'INR', 0)}
                                            </div>
                                            <div className="text-[11px] text-muted-ink">{margin.toFixed(1)}%</div>
                                        </td>
                                        <td className="text-right">
                                            <div className="inline-flex items-center gap-2.5 justify-end">
                                                <div className="bg-paper-3 rounded-full h-1.5 w-20 overflow-hidden shrink-0">
                                                    <div
                                                        className={cn(
                                                            'h-full rounded-full',
                                                            pct > 100
                                                                ? 'bg-error'
                                                                : pct > 85
                                                                  ? 'bg-signal'
                                                                  : 'bg-accent',
                                                        )}
                                                        style={{ width: `${Math.min(pct, 100)}%` }}
                                                    />
                                                </div>
                                                <span className="text-xs font-mono text-ink-2 tabular-nums">
                                                    {logged.toFixed(1)}/{project.estimatedHours}h
                                                </span>
                                            </div>
                                        </td>
                                    </tr>
                                );
                            })
                        )}
                    </tbody>
                </table>
            </div>
        </div>
    );
};

export default ActiveProjectsTable;
