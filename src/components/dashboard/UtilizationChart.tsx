import React, { useEffect, useState } from 'react';
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip } from 'recharts';
import { apiClient } from '../../services/apiClient';
import type { TimeEntry } from '../../types/schema';
import { durationToSeconds } from '../../lib/duration';

const UtilizationChart: React.FC = () => {
    const [entries, setEntries] = useState<TimeEntry[]>([]);

    useEffect(() => {
        apiClient.get<TimeEntry[]>('/entries').then(setEntries).catch(() => {});
        const interval = setInterval(() => {
            apiClient.get<TimeEntry[]>('/entries').then(setEntries).catch(() => {});
        }, 5000);
        return () => clearInterval(interval);
    }, []);

    const totalSeconds = entries.reduce((acc, curr) => acc + durationToSeconds(curr), 0);
    const billableSeconds = entries.filter(e => e.isBillable).reduce((acc, curr) => acc + durationToSeconds(curr), 0);
    const nonBillableSeconds = totalSeconds - billableSeconds;

    const billableHours = Math.round((billableSeconds / 3600) * 100) / 100;
    const nonBillableHours = Math.round((nonBillableSeconds / 3600) * 100) / 100;

    const data = [
        { name: 'Billable', value: billableHours, color: '#3b82f6' },
        { name: 'Non-Billable', value: nonBillableHours, color: '#94a3b8' },
    ];

    const utilization = totalSeconds > 0 ? Math.round((billableSeconds / totalSeconds) * 100) : 0;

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
