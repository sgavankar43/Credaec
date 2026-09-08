import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
    BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell
} from 'recharts';
import { ArrowRight, Search } from 'lucide-react';
import { formatHoursDecimal, formatMoney } from '../../../../services/reportData';
import type { ReportDataset } from '../../../../services/reportData';

interface ClientSummaryReportProps {
    dataset: ReportDataset;
}

const ClientSummaryReport: React.FC<ClientSummaryReportProps> = ({ dataset }) => {
    const navigate = useNavigate();
    const [search, setSearch] = useState('');

    const rows = dataset.clients.filter(c =>
        c.name.toLowerCase().includes(search.toLowerCase())
    );

    const chartData = dataset.clients
        .filter(c => c.rangeBillableMinutes > 0 || c.rangeMinutes > 0)
        .map(c => ({
            name: c.name.length > 14 ? `${c.name.substring(0, 13)}…` : c.name,
            hours: +(c.rangeBillableMinutes / 60).toFixed(1),
        }));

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

            {/* Top Section: Hours Chart */}
            <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
                <h3 className="text-lg font-semibold text-slate-800 mb-4">Billable Hours by Client ({dataset.rangeLabel})</h3>
                <div className="h-72 w-full" style={{ minWidth: 0, minHeight: 0 }}>
                    <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={chartData} margin={{ top: 20, right: 30, left: 20, bottom: 5 }}>
                            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                            <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: '#64748b', fontSize: 11 }} interval={0} />
                            <YAxis
                                axisLine={false}
                                tickLine={false}
                                tick={{ fill: '#64748b' }}
                                tickFormatter={(val) => `${val}h`}
                            />
                            <Tooltip
                                cursor={{ fill: '#f8fafc' }}
                                contentStyle={{ backgroundColor: '#fff', borderRadius: '8px', border: '1px solid #e2e8f0' }}
                                formatter={(value) => [`${value}h`, 'Billable Hours']}
                            />
                            <Bar dataKey="hours" radius={[4, 4, 0, 0]} barSize={40}>
                                {chartData.map((_, index) => (
                                    <Cell key={`cell-${index}`} fill={index % 2 === 0 ? '#3b82f6' : '#60a5fa'} />
                                ))}
                            </Bar>
                        </BarChart>
                    </ResponsiveContainer>
                </div>
            </div>

            {/* Bottom Section: Client List Table */}
            <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
                <div className="p-6 border-b border-slate-100 flex justify-between items-center">
                    <h3 className="text-lg font-semibold text-slate-800">Client Portfolio</h3>
                    <div className="flex space-x-2">
                        <div className="relative">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                            <input
                                type="text"
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                placeholder="Search clients..."
                                className="pl-9 pr-4 py-2 border border-slate-200 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                            />
                        </div>
                    </div>
                </div>

                <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                        <thead className="bg-slate-50 text-slate-500 font-medium border-b border-slate-100">
                            <tr>
                                <th className="px-6 py-4">Client Name</th>
                                <th className="px-6 py-4 text-center">Projects</th>
                                <th className="px-6 py-4 text-right">Hours (Period)</th>
                                <th className="px-6 py-4 text-right">Invoiced to Date</th>
                                <th className="px-6 py-4 text-right">Paid</th>
                                <th className="px-6 py-4 text-right">Outstanding</th>
                                <th className="px-6 py-4">Status</th>
                                <th className="px-6 py-4"></th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {rows.map((client) => {
                                const isInternal = client.id === 'internal';
                                return (
                                    <tr
                                        key={client.id}
                                        onClick={() => !isInternal && navigate(`/admin/clients/${client.id}`)}
                                        className={("hover:bg-slate-50 transition-colors group " + (isInternal ? "" : "cursor-pointer"))}
                                    >
                                        <td className="px-6 py-4 font-medium text-slate-900">
                                            <div className="flex items-center">
                                                <div className="h-8 w-8 rounded-full bg-blue-100 text-blue-600 flex items-center justify-center mr-3 text-xs font-bold">
                                                    {client.name.substring(0, 2).toUpperCase()}
                                                </div>
                                                {client.name}
                                            </div>
                                        </td>
                                        <td className="px-6 py-4 text-center">
                                            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-slate-800">
                                                {client.activeProjects} active / {client.totalProjects}
                                            </span>
                                        </td>
                                        <td className="px-6 py-4 text-right text-slate-600 font-mono">
                                            {formatHoursDecimal(client.rangeBillableMinutes)}
                                            <span className="block text-xs text-slate-400">{formatHoursDecimal(client.rangeMinutes)} total</span>
                                        </td>
                                        <td className="px-6 py-4 text-right text-slate-900 font-mono font-medium">
                                            {isInternal ? <span className="text-slate-400 text-xs">-</span> : formatMoney(client.invoiced, client.currency)}
                                        </td>
                                        <td className="px-6 py-4 text-right text-emerald-600 font-mono">
                                            {isInternal ? <span className="text-slate-400 text-xs">-</span> : formatMoney(client.paid, client.currency)}
                                        </td>
                                        <td className="px-6 py-4 text-right font-mono font-medium">
                                            {isInternal
                                                ? <span className="text-slate-400 text-xs">-</span>
                                                : <span className={client.outstanding > 0 ? 'text-amber-600' : 'text-slate-400'}>
                                                    {formatMoney(client.outstanding, client.currency)}
                                                </span>}
                                        </td>
                                        <td className="px-6 py-4">
                                            <span className={("inline-flex items-center px-2 py-1 rounded-full text-xs font-medium " +
                                                (client.status === 'ACTIVE' ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'))}>
                                                {client.status === 'ACTIVE' ? 'Active' : client.status.toLowerCase()}
                                            </span>
                                        </td>
                                        <td className="px-6 py-4 text-right">
                                            {!isInternal && (
                                                <button className="text-slate-400 hover:text-blue-600 opacity-0 group-hover:opacity-100 transition-all">
                                                    <ArrowRight className="h-4 w-4" />
                                                </button>
                                            )}
                                        </td>
                                    </tr>
                                );
                            })}
                            {rows.length === 0 && (
                                <tr>
                                    <td colSpan={8} className="px-6 py-8 text-center text-slate-500">
                                        No clients match "{search}".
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

export default ClientSummaryReport;
