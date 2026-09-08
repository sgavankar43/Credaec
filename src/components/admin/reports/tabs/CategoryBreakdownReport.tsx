import React from 'react';
import {
    BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell, PieChart, Pie, Legend
} from 'recharts';
import { Download } from 'lucide-react';
import { buildReportCsv, downloadCsv, formatHoursDecimal } from '../../../../services/reportData';
import type { ReportDataset } from '../../../../services/reportData';
import { useToast } from '../../../../hooks/useToast';

interface CategoryBreakdownReportProps {
    dataset: ReportDataset;
}

const CategoryBreakdownReport: React.FC<CategoryBreakdownReportProps> = ({ dataset }) => {
    const { success } = useToast();

    const categories = dataset.categories;
    const totalMinutes = dataset.totals.totalMinutes;
    const hasData = totalMinutes > 0;

    const handleExport = () => {
        const { filename, csv } = buildReportCsv('categories', dataset);
        downloadCsv(filename, csv);
        success(`Exported ${filename}.`);
    };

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

            {/* Top Section: Distribution Charts */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">

                {/* Pie Chart: Percentage Split */}
                <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
                    <h3 className="text-lg font-semibold text-slate-800 mb-4">Time Distribution by Activity</h3>
                    <div className="h-72 w-full" style={{ minWidth: 0, minHeight: 0 }}>
                        <ResponsiveContainer width="100%" height="100%">
                            <PieChart>
                                <Pie
                                    data={categories}
                                    dataKey="totalMinutes"
                                    nameKey="name"
                                    cx="50%"
                                    cy="50%"
                                    innerRadius={60}
                                    outerRadius={100}
                                    paddingAngle={2}
                                >
                                    {categories.map((entry) => (
                                        <Cell key={`cell-${entry.id}`} fill={entry.color} />
                                    ))}
                                </Pie>
                                <Tooltip formatter={(value) => [formatHoursDecimal(Number(value) || 0), 'Hours']} />
                                <Legend layout="vertical" align="right" verticalAlign="middle" wrapperStyle={{ fontSize: 12 }} />
                            </PieChart>
                        </ResponsiveContainer>
                    </div>
                </div>

                {/* Bar Chart: Hours Comparison */}
                <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
                    <h3 className="text-lg font-semibold text-slate-800 mb-4">Hours by Category</h3>
                    <div className="h-72 w-full" style={{ minWidth: 0, minHeight: 0 }}>
                        <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={categories} layout="vertical" margin={{ top: 5, right: 30, left: 40, bottom: 5 }}>
                                <CartesianGrid strokeDasharray="3 3" horizontal={true} vertical={false} stroke="#e2e8f0" />
                                <XAxis type="number" hide />
                                <YAxis dataKey="name" type="category" width={100} tick={{ fontSize: 11, fill: '#64748b' }} />
                                <Tooltip
                                    cursor={{ fill: '#f8fafc' }}
                                    contentStyle={{ backgroundColor: '#fff', borderRadius: '8px', border: '1px solid #e2e8f0' }}
                                    formatter={(value) => [formatHoursDecimal(Number(value) || 0), 'Hours']}
                                />
                                <Bar dataKey="totalMinutes" radius={[0, 4, 4, 0]} barSize={20} name="Hours">
                                    {categories.map((entry) => (
                                        <Cell key={`cell-${entry.id}`} fill={entry.color} />
                                    ))}
                                </Bar>
                            </BarChart>
                        </ResponsiveContainer>
                    </div>
                </div>
            </div>

            {/* Bottom Section: Detailed Breakdown Table */}
            <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
                <div className="p-6 border-b border-slate-100 flex justify-between items-center">
                    <h3 className="text-lg font-semibold text-slate-800">Detailed Activity Breakdown</h3>
                    <button
                        onClick={handleExport}
                        className="flex items-center gap-2 text-sm text-blue-600 hover:text-blue-700 font-medium"
                    >
                        <Download className="h-4 w-4" />
                        Export CSV
                    </button>
                </div>

                <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                        <thead className="bg-slate-50 text-slate-500 font-medium border-b border-slate-100">
                            <tr>
                                <th className="px-6 py-4">Task Category</th>
                                <th className="px-6 py-4 text-right">Total Hours</th>
                                <th className="px-6 py-4 text-right">Billable</th>
                                <th className="px-6 py-4 text-right">Non-Billable</th>
                                <th className="px-6 py-4 text-center">% Contribution</th>
                                <th className="px-6 py-4">Top Project</th>
                                <th className="px-6 py-4 text-center">Entries</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {categories.map((cat) => {
                                const contribution = Math.round((cat.totalMinutes / totalMinutes) * 100);
                                return (
                                    <tr key={cat.id} className="hover:bg-slate-50 transition-colors">
                                        <td className="px-6 py-4 font-medium text-slate-900 flex items-center">
                                            <span className="h-3 w-3 rounded-full mr-3" style={{ backgroundColor: cat.color }}></span>
                                            {cat.name}
                                            {!cat.isBillable && (
                                                <span className="ml-2 text-xs px-1.5 py-0.5 rounded bg-slate-100 text-slate-500">non-billable</span>
                                            )}
                                        </td>
                                        <td className="px-6 py-4 text-right text-slate-900 font-medium font-mono">{formatHoursDecimal(cat.totalMinutes)}</td>
                                        <td className="px-6 py-4 text-right text-emerald-600 font-mono">{formatHoursDecimal(cat.billableMinutes)}</td>
                                        <td className="px-6 py-4 text-right text-slate-500 font-mono">{formatHoursDecimal(cat.nonBillableMinutes)}</td>
                                        <td className="px-6 py-4">
                                            <div className="flex items-center justify-center">
                                                <div className="w-16 bg-slate-100 rounded-full h-1.5 mr-2">
                                                    <div className="h-1.5 rounded-full" style={{ width: `${contribution}%`, backgroundColor: cat.color }}></div>
                                                </div>
                                                <span className="text-xs text-slate-500">{contribution}%</span>
                                            </div>
                                        </td>
                                        <td className="px-6 py-4 text-xs text-slate-500">{cat.topProject}</td>
                                        <td className="px-6 py-4 text-center text-slate-600">{cat.entryCount}</td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    );
};

export default CategoryBreakdownReport;
