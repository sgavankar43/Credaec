import React, { useMemo } from 'react';
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip } from 'recharts';
import { mockBackend } from '../../services/mockBackend';
import type { TimeEntry } from '../../types/schema';

const UtilizationChart: React.FC = () => {
    const { data, utilization } = useMemo(() => {
        const entries: TimeEntry[] = mockBackend.getEntries();
        const totalMinutes = entries.reduce((acc, curr) => acc + curr.durationMinutes, 0);
        const billableMinutes = entries.filter(e => e.isBillable).reduce((acc, curr) => acc + curr.durationMinutes, 0);
        const nonBillableMinutes = totalMinutes - billableMinutes;

        // Convert to hours for display
        const billableHours = Math.round(billableMinutes / 60);
        const nonBillableHours = Math.round(nonBillableMinutes / 60);

        const chartData = [
            { name: 'Billable', value: billableHours, color: '#3b82f6' }, // Blue
            { name: 'Non-Billable', value: nonBillableHours, color: '#94a3b8' }, // Slate
        ];

        const utilPct = totalMinutes > 0 ? Math.round((billableMinutes / totalMinutes) * 100) : 0;

        return { data: chartData, utilization: utilPct };
    }, []);

    return (
        <div className="bg-white p-6 rounded-xl border border-slate-100 shadow-sm">
            <h3 className="text-lg font-semibold text-slate-800 mb-4">Billable vs Non-Billable</h3>

            <div className="relative h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                        <Pie
                            data={data}
                            cx="50%"
                            cy="50%"
                            innerRadius={70}
                            outerRadius={100}
                            paddingAngle={5}
                            dataKey="value"
                            stroke="none"
                            cornerRadius={5}
                        >
                            {data.map((entry, index) => (
                                <Cell key={`cell-${index}`} fill={entry.color} />
                            ))}
                        </Pie>
                        <Tooltip />
                    </PieChart>
                </ResponsiveContainer>

                <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                    <div className="text-3xl font-bold text-slate-800">{utilization}%</div>
                    <div className="text-xs text-slate-500 font-medium uppercase tracking-wide">Utilization</div>
                </div>
            </div>

            <div className="flex items-center justify-center gap-6 mt-4">
                {data.map(entry => (
                    <div key={entry.name} className="flex items-center gap-2">
                        <span className="h-3 w-3 rounded-full" style={{ backgroundColor: entry.color }} />
                        <span className="text-sm text-slate-600">{entry.name}</span>
                    </div>
                ))}
            </div>
        </div>
    );
};

export default UtilizationChart;
