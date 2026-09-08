import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
    BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend
} from 'recharts';
import { ArrowRight, AlertTriangle, Search } from 'lucide-react';
import { cn } from '../../../../lib/utils';
import { formatHoursDecimal, formatMoney } from '../../../../services/reportData';
import type { ReportDataset } from '../../../../services/reportData';

interface ProjectPerformanceReportProps {
    dataset: ReportDataset;
}

type ViewMode = 'cost' | 'hours';

const ProjectPerformanceReport: React.FC<ProjectPerformanceReportProps> = ({ dataset }) => {
    const navigate = useNavigate();
    const [viewMode, setViewMode] = useState<ViewMode>('cost');
    const [search, setSearch] = useState('');

    const rows = dataset.projects.filter(p =>
        p.name.toLowerCase().includes(search.toLowerCase()) ||
        p.clientName.toLowerCase().includes(search.toLowerCase())
    );

    const projectCost = (p: (typeof dataset.projects)[number]): { budget: number; spent: number } => ({
        budget: p.budgetAmount ?? Math.round(p.estimatedHours * p.rate),
        spent: Math.round(p.usedHours * p.rate),
    });

    const chartData = dataset.projects.map(p => {
        const name = p.name.split(' ').slice(0, 2).join(' ');
        if (viewMode === 'hours') {
            return { name, budget: p.estimatedHours, actual: p.usedHours };
        }
        const cost = projectCost(p);
        return { name, budget: cost.budget, actual: cost.spent };
    });

    const hasData = dataset.totals.totalMinutes > 0;

    if (!hasData) {
        return (
            <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-12 text-center">
                <p className="text-slate-500">No timesheet entries match the current filters for {dataset.rangeLabel}.</p>
                <p className="text-sm text-slate-400 mt-1">Adjust the date range or filters above.</p>
            </div>
        );
    }

    return (
        <div className="space-y-6">

            {/* Top Section: Charts */}
            <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
                <div className="flex justify-between items-center mb-6">
                    <h3 className="text-lg font-semibold text-slate-800">
                        {viewMode === 'cost' ? 'Budget vs Actual Cost' : 'Estimated vs Actual Hours'}
                    </h3>
                    <div className="flex bg-slate-100 rounded-lg p-1">
                        <button
                            onClick={() => setViewMode('cost')}
                            className={cn("px-3 py-1 rounded text-xs font-medium transition-colors",
                                viewMode === 'cost' ? "bg-white shadow-sm text-slate-800" : "text-slate-500 hover:text-slate-800")}
                        >
                            Cost ($)
                        </button>
                        <button
                            onClick={() => setViewMode('hours')}
                            className={cn("px-3 py-1 rounded text-xs font-medium transition-colors",
                                viewMode === 'hours' ? "bg-white shadow-sm text-slate-800" : "text-slate-500 hover:text-slate-800")}
                        >
                            Hours (h)
                        </button>
                    </div>
                </div>

                <div className="h-80 w-full" style={{ minWidth: 0, minHeight: 0 }}>
                    <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={chartData} margin={{ top: 20, right: 30, left: 20, bottom: 5 }}>
                            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                            <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: '#64748b', fontSize: 12 }} />
                            <YAxis
                                axisLine={false}
                                tickLine={false}
                                tick={{ fill: '#64748b' }}
                                tickFormatter={(val) => viewMode === 'cost' ? `$${Number(val) / 1000}k` : `${val}h`}
                            />
                            <Tooltip
                                cursor={{ fill: '#f8fafc' }}
                                contentStyle={{ backgroundColor: '#fff', borderRadius: '8px', border: '1px solid #e2e8f0' }}
                                formatter={(value, name) =>
                                    viewMode === 'cost'
                                        ? [`$${(Number(value) || 0).toLocaleString()}`, name === 'budget' ? 'Total Budget' : 'Actual Spent']
                                        : [`${value}h`, name === 'budget' ? 'Estimated Hours' : 'Hours to Date']
                                }
                            />
                            <Legend
                                verticalAlign="top"
                                align="right"
                                formatter={(value) => value === 'budget'
                                    ? (viewMode === 'cost' ? 'Total Budget' : 'Estimated Hours')
                                    : (viewMode === 'cost' ? 'Actual Spent' : 'Hours to Date')}
                            />
                            <Bar dataKey="budget" fill="#e2e8f0" radius={[4, 4, 0, 0]} barSize={32} />
                            <Bar dataKey="actual" fill="#3b82f6" radius={[4, 4, 0, 0]} barSize={32} />
                        </BarChart>
                    </ResponsiveContainer>
                </div>
            </div>

            {/* Bottom Section: Detailed Table */}
            <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
                <div className="p-6 border-b border-slate-100 flex justify-between items-center">
                    <h3 className="text-lg font-semibold text-slate-800">Project Financials</h3>
                    <div className="flex space-x-2">
                        <div className="relative">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                            <input
                                type="text"
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                placeholder="Search projects..."
                                className="pl-9 pr-4 py-2 border border-slate-200 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                            />
                        </div>
                    </div>
                </div>

                <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                        <thead className="bg-slate-50 text-slate-500 font-medium border-b border-slate-100">
                            <tr>
                                <th className="px-6 py-4">Project / Client</th>
                                <th className="px-6 py-4 text-right">Est. Hours</th>
                                <th className="px-6 py-4 text-right">Hours to Date</th>
                                <th className="px-6 py-4 text-center">Budget Used</th>
                                <th className="px-6 py-4 text-right">Hours (Period)</th>
                                <th className="px-6 py-4 text-right">Revenue (Period)</th>
                                <th className="px-6 py-4">Status</th>
                                <th className="px-6 py-4"></th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {rows.map((project) => {
                                return (
                                    <tr
                                        key={project.id}
                                        onClick={() => navigate('/admin/projects')}
                                        className="hover:bg-slate-50 transition-colors group cursor-pointer"
                                    >
                                        <td className="px-6 py-4">
                                            <div className="font-medium text-slate-900">{project.name}</div>
                                            <div className="text-xs text-slate-500">{project.clientName}{project.code ? ` · ${project.code}` : ''}</div>
                                        </td>
                                        <td className="px-6 py-4 text-right text-slate-600 font-mono">{project.estimatedHours.toLocaleString()}</td>
                                        <td className="px-6 py-4 text-right text-slate-900 font-mono font-medium">{project.usedHours.toLocaleString()}</td>
                                        <td className="px-6 py-4">
                                            <div className="flex items-center justify-center">
                                                <div className="w-16 bg-slate-100 rounded-full h-1.5 mr-2">
                                                    <div
                                                        className={cn("h-1.5 rounded-full",
                                                            project.usedPct >= 100 ? 'bg-red-500' : project.usedPct >= 80 ? 'bg-amber-500' : 'bg-emerald-500')}
                                                        style={{ width: `${Math.min(project.usedPct, 100)}%` }}
                                                    ></div>
                                                </div>
                                                <span className="text-xs text-slate-500 w-9 text-right">{project.usedPct}%</span>
                                            </div>
                                        </td>
                                        <td className="px-6 py-4 text-right text-slate-600 font-mono">
                                            {formatHoursDecimal(project.rangeMinutes)}
                                            <span className="block text-xs text-slate-400">{formatHoursDecimal(project.rangeBillableMinutes)} billable</span>
                                        </td>
                                        <td className="px-6 py-4 text-right text-slate-900 font-mono font-medium">
                                            {project.isInternal
                                                ? <span className="text-slate-400 text-xs">Internal</span>
                                                : formatMoney(project.rangeRevenue, project.currency)}
                                            {!project.isInternal && (
                                                <span className="block text-xs text-slate-400">{project.currency === 'INR' ? '₹' : '$'}{project.rate}/h</span>
                                            )}
                                        </td>
                                        <td className="px-6 py-4">
                                            <div className="flex items-center">
                                                {project.usedPct >= 100 && <AlertTriangle className="h-3 w-3 text-red-500 mr-2" />}
                                                <span className={cn("text-xs font-medium px-2 py-1 rounded-full",
                                                    project.status === 'ACTIVE' ? "bg-emerald-50 text-emerald-700" :
                                                        project.status === 'COMPLETED' ? "bg-blue-50 text-blue-700" :
                                                            project.status === 'ON_HOLD' ? "bg-amber-50 text-amber-700" :
                                                                "bg-slate-100 text-slate-600"
                                                )}>
                                                    {project.status.replace('_', ' ')}
                                                </span>
                                            </div>
                                        </td>
                                        <td className="px-6 py-4 text-right">
                                            <button className="text-slate-400 hover:text-blue-600 opacity-0 group-hover:opacity-100 transition-all">
                                                <ArrowRight className="h-4 w-4" />
                                            </button>
                                        </td>
                                    </tr>
                                );
                            })}
                            {rows.length === 0 && (
                                <tr>
                                    <td colSpan={8} className="px-6 py-8 text-center text-slate-500">
                                        No projects match "{search}".
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    );
};

export default ProjectPerformanceReport;
