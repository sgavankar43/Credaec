import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
    BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
    PieChart, Pie, Cell
} from 'recharts';
import { ArrowRight, Search } from 'lucide-react';
import { formatHoursDecimal } from '../../../../services/reportData';
import type { ReportDataset, EntryGroupStatus } from '../../../../services/reportData';
import { cn } from '../../../../lib/utils';

interface EmployeeProductivityReportProps {
    dataset: ReportDataset;
}

const STATUS_STYLES: Record<EntryGroupStatus, { label: string; dot: string }> = {
    APPROVED: { label: 'Approved', dot: 'bg-emerald-500' },
    LOCKED: { label: 'Locked', dot: 'bg-slate-500' },
    SUBMITTED: { label: 'Submitted', dot: 'bg-amber-500' },
    REJECTED: { label: 'Rejected', dot: 'bg-red-500' },
    DRAFT: { label: 'Draft', dot: 'bg-slate-400' },
    NO_ENTRIES: { label: 'No Entries', dot: 'bg-slate-300' },
};

const EmployeeProductivityReport: React.FC<EmployeeProductivityReportProps> = ({ dataset }) => {
    const navigate = useNavigate();
    const [search, setSearch] = useState('');

    const rows = dataset.employees.filter(e =>
        e.name.toLowerCase().includes(search.toLowerCase())
    );

    const chartData = dataset.employees.map(e => ({
        name: e.name.split(' ')[0],
        billable: +(e.billableMinutes / 60).toFixed(1),
        nonBillable: +(e.nonBillableMinutes / 60).toFixed(1),
    }));

    const utilizationData = [
        { name: 'Billable', value: +(dataset.totals.billableMinutes / 60).toFixed(1), color: '#3b82f6' },
        { name: 'Non-Billable', value: +(dataset.totals.nonBillableMinutes / 60).toFixed(1), color: '#e2e8f0' },
    ];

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
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

                {/* Bar Chart: Hours Breakdown */}
                <div className="lg:col-span-2 bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
                    <h3 className="text-lg font-semibold text-slate-800 mb-4">Hours Distribution</h3>
                    <div className="h-72 w-full" style={{ minWidth: 0, minHeight: 0 }}>
                        <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={chartData} margin={{ top: 10, right: 30, left: 0, bottom: 0 }}>
                                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                                <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: '#64748b' }} />
                                <YAxis axisLine={false} tickLine={false} tick={{ fill: '#64748b' }} />
                                <Tooltip
                                    contentStyle={{ backgroundColor: '#fff', borderRadius: '8px', border: '1px solid #e2e8f0' }}
                                    cursor={{ fill: '#f8fafc' }}
                                    formatter={(value, name) => [`${value}h`, name]}
                                />
                                <Bar dataKey="billable" name="Billable Hours" fill="#3b82f6" radius={[4, 4, 0, 0]} stackId="a" />
                                <Bar dataKey="nonBillable" name="Non-Billable" fill="#94a3b8" radius={[4, 4, 0, 0]} stackId="a" />
                            </BarChart>
                        </ResponsiveContainer>
                    </div>
                </div>

                {/* Pie Chart: Overall Utilization */}
                <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
                    <h3 className="text-lg font-semibold text-slate-800 mb-4">Overall Utilization</h3>
                    <div className="h-72 w-full relative" style={{ minWidth: 0, minHeight: 0 }}>
                        <ResponsiveContainer width="100%" height="100%">
                            <PieChart>
                                <Pie
                                    data={utilizationData}
                                    innerRadius={60}
                                    outerRadius={85}
                                    paddingAngle={5}
                                    dataKey="value"
                                    nameKey="name"
                                >
                                    {utilizationData.map((entry, index) => (
                                        <Cell key={`cell-${index}`} fill={entry.color} />
                                    ))}
                                </Pie>
                                <Tooltip formatter={(value, name) => [`${value}h`, name]} />
                            </PieChart>
                        </ResponsiveContainer>
                        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                            <div className="text-center">
                                <span className="text-2xl font-bold text-slate-900">{dataset.totals.utilization}%</span>
                                <span className="block text-xs text-slate-500">Avg Utilization</span>
                            </div>
                        </div>
                        <div className="absolute bottom-0 left-0 right-0 flex justify-center gap-4 text-xs text-slate-500">
                            <span className="flex items-center"><span className="h-2.5 w-2.5 rounded-full bg-blue-500 mr-1.5"></span>Billable</span>
                            <span className="flex items-center"><span className="h-2.5 w-2.5 rounded-full bg-slate-200 mr-1.5"></span>Non-Billable</span>
                        </div>
                    </div>
                </div>
            </div>

            {/* Bottom Section: Detailed Table */}
            <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
                <div className="p-6 border-b border-slate-100 flex justify-between items-center">
                    <h3 className="text-lg font-semibold text-slate-800">Detailed Employee Performance</h3>
                    <div className="flex space-x-2">
                        <div className="relative">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                            <input
                                type="text"
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                placeholder="Search employees..."
                                className="pl-9 pr-4 py-2 border border-slate-200 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                            />
                        </div>
                    </div>
                </div>

                <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                        <thead className="bg-slate-50 text-slate-500 font-medium border-b border-slate-100">
                            <tr>
                                <th className="px-6 py-4">Employee</th>
                                <th className="px-6 py-4 text-right">Total Hours</th>
                                <th className="px-6 py-4 text-right">Billable</th>
                                <th className="px-6 py-4 text-right">Non-Billable</th>
                                <th className="px-6 py-4 text-center">Utilization</th>
                                <th className="px-6 py-4 text-center">Projects</th>
                                <th className="px-6 py-4">Approval Status</th>
                                <th className="px-6 py-4"></th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {rows.map((emp) => {
                                const status = STATUS_STYLES[emp.status] || STATUS_STYLES.NO_ENTRIES;
                                return (
                                    <tr
                                        key={emp.id}
                                        onClick={() => navigate('/admin/timesheets')}
                                        className="hover:bg-slate-50 transition-colors group cursor-pointer"
                                    >
                                        <td className="px-6 py-4">
                                            <div className="flex items-center">
                                                <div className="h-8 w-8 rounded-full bg-blue-100 text-blue-600 flex items-center justify-center mr-3 text-xs font-bold">
                                                    {emp.initials}
                                                </div>
                                                <div>
                                                    <div className="font-medium text-slate-900">{emp.name}</div>
                                                    {emp.department && <div className="text-xs text-slate-500">{emp.department}</div>}
                                                </div>
                                            </div>
                                        </td>
                                        <td className="px-6 py-4 text-right text-slate-600 font-mono">{formatHoursDecimal(emp.totalMinutes)}</td>
                                        <td className="px-6 py-4 text-right text-emerald-600 font-medium font-mono">{formatHoursDecimal(emp.billableMinutes)}</td>
                                        <td className="px-6 py-4 text-right text-slate-500 font-mono">{formatHoursDecimal(emp.nonBillableMinutes)}</td>
                                        <td className="px-6 py-4 text-center">
                                            <span className={cn("inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium",
                                                emp.utilization >= 80 ? 'bg-emerald-100 text-emerald-800' :
                                                    emp.utilization >= 50 ? 'bg-amber-100 text-amber-800' : 'bg-red-100 text-red-800'
                                            )}>
                                                {emp.utilization}%
                                            </span>
                                        </td>
                                        <td className="px-6 py-4 text-center text-slate-600">{emp.projectCount}</td>
                                        <td className="px-6 py-4">
                                            <div className="flex items-center">
                                                <span className={cn("h-2 w-2 rounded-full mr-2", status.dot)}></span>
                                                {status.label}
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
                                        No employees match "{search}".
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

export default EmployeeProductivityReport;
