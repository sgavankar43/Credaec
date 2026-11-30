import React, { useMemo, useState } from 'react';
import { Download, Layers } from 'lucide-react';
import { format } from 'date-fns';
import { downloadCsv, csvEscape } from '../../../services/reportData';
import { useToast } from '../../../hooks/useToast';

export interface CostingEntry {
    id: string;
    employeeName: string;
    date: string;
    project: string;
    category: string;
    hours: number;
    isBillable: boolean;
    hourlyRate: number;
    costAmount: number;
    status: 'APPROVED' | 'PENDING' | 'REJECTED';
}

interface CostBreakdownTabProps {
    data: CostingEntry[];
}

type GroupBy = 'employee' | 'project' | 'date';

const CostBreakdownTab: React.FC<CostBreakdownTabProps> = ({ data }) => {
    const { success } = useToast();
    const [groupBy, setGroupBy] = useState<GroupBy>('employee');

    const formatCurrency = (amount: number) => {
        return new Intl.NumberFormat('en-US', {
            style: 'currency',
            currency: 'USD',
        }).format(amount);
    };

    const groupKey = (item: CostingEntry): string =>
        groupBy === 'employee' ? item.employeeName : groupBy === 'project' ? item.project : item.date;

    const groups = useMemo(() => {
        const map = new Map<string, CostingEntry[]>();
        for (const item of data) {
            const key = groupKey(item);
            if (!map.has(key)) map.set(key, []);
            map.get(key)!.push(item);
        }
        return Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0]));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [data, groupBy]);

    const totalHours = data.reduce((acc, curr) => acc + curr.hours, 0);
    const totalCost = data.reduce((acc, curr) => acc + curr.costAmount, 0);

    const getStatusBadge = (status: CostingEntry['status']) => {
        switch (status) {
            case 'APPROVED':
                return <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-blue-50 text-blue-700">APPROVED</span>;
            case 'PENDING':
                return <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-amber-50 text-amber-700">PENDING</span>;
            case 'REJECTED':
                return <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-rose-50 text-rose-700">REJECTED</span>;
        }
    };

    const handleExport = () => {
        const rows: (string | number)[][] = [
            ['Employee', 'Date', 'Project', 'Category', 'Hours', 'Billable', 'Rate', 'Cost', 'Status'],
            ...data.map(item => [
                item.employeeName,
                item.date,
                item.project,
                item.category,
                item.hours.toFixed(2),
                item.isBillable ? 'Yes' : 'No',
                item.hourlyRate.toFixed(2),
                item.costAmount.toFixed(2),
                item.status
            ])
        ];
        const csv = rows.map(r => r.map(csvEscape).join(',')).join('\n');
        downloadCsv(`cost_breakdown_${format(new Date(), 'yyyy-MM-dd')}.csv`, csv);
        success('Cost sheet exported as CSV.');
    };

    return (
        <div className="space-y-4">
            {/* Toolbar for this tab */}
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 bg-white p-3 rounded-xl border border-slate-200">
                <div className="flex items-center space-x-2">
                    <Layers className="h-4 w-4 text-slate-400 ml-2" />
                    <span className="text-sm font-medium text-slate-600">Group By:</span>
                    <select
                        className="text-xs border-slate-200 rounded-lg focus:ring-blue-500 focus:border-blue-500 bg-slate-50"
                        value={groupBy}
                        onChange={(e) => setGroupBy(e.target.value as GroupBy)}
                    >
                        <option value="employee">Employee</option>
                        <option value="project">Project</option>
                        <option value="date">Date</option>
                    </select>
                    <span className="text-xs text-slate-400">
                        {data.length} entries · {totalHours.toFixed(2)}h · {formatCurrency(totalCost)}
                    </span>
                </div>
                <button
                    onClick={handleExport}
                    className="flex items-center px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-50 border border-slate-200 rounded-lg transition-colors font-medium"
                >
                    <Download className="h-3.5 w-3.5 mr-2" />
                    Export Cost Sheet
                </button>
            </div>

            <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
                <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm whitespace-nowrap">
                        <thead className="bg-slate-50 text-slate-500 font-medium border-b border-slate-200">
                            <tr>
                                <th className="px-4 py-3">Employee</th>
                                <th className="px-4 py-3">Date</th>
                                <th className="px-4 py-3">Project</th>
                                <th className="px-4 py-3">Category</th>
                                <th className="px-4 py-3 text-center">Hours</th>
                                <th className="px-4 py-3 text-center">Billable?</th>
                                <th className="px-4 py-3 text-right">Rate</th>
                                <th className="px-4 py-3 text-right">Cost</th>
                                <th className="px-4 py-3">Status</th>
                            </tr>
                        </thead>
                        {data.length === 0 ? (
                            <tbody>
                                <tr>
                                    <td colSpan={9} className="px-4 py-8 text-center text-slate-400">
                                        No cost entries match the current filters.
                                    </td>
                                </tr>
                            </tbody>
                        ) : (
                            groups.map(([group, items]) => {
                                const groupHours = items.reduce((acc, curr) => acc + curr.hours, 0);
                                const groupCost = items.reduce((acc, curr) => acc + curr.costAmount, 0);
                                const groupLabel = groupBy === 'date' && /^\d{4}-\d{2}-\d{2}$/.test(group)
                                    ? format(new Date(`${group}T00:00:00`), 'MMM d, yyyy')
                                    : group;
                                return (
                                    <tbody key={group} className="divide-y divide-slate-100">
                                        <tr className="bg-slate-50/70 border-t border-slate-200">
                                            <td colSpan={4} className="px-4 py-2 text-xs font-semibold text-slate-600 uppercase tracking-wide">
                                                {groupLabel} <span className="font-normal normal-case text-slate-400">({items.length} {items.length === 1 ? 'entry' : 'entries'})</span>
                                            </td>
                                            <td className="px-4 py-2 text-center text-xs font-semibold text-slate-700">{groupHours.toFixed(2)}</td>
                                            <td colSpan={2}></td>
                                            <td className="px-4 py-2 text-right text-xs font-semibold text-slate-700">{formatCurrency(groupCost)}</td>
                                            <td></td>
                                        </tr>
                                        {items.map((item) => (
                                            <tr key={item.id} className="hover:bg-slate-50">
                                                <td className="px-4 py-3 font-medium text-slate-900">{item.employeeName}</td>
                                                <td className="px-4 py-3 text-slate-500">{item.date}</td>
                                                <td className="px-4 py-3 text-slate-600">{item.project}</td>
                                                <td className="px-4 py-3 text-slate-500">
                                                    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs bg-slate-100 text-slate-600 border border-slate-200">
                                                        {item.category}
                                                    </span>
                                                </td>
                                                <td className="px-4 py-3 text-center font-medium">{item.hours.toFixed(2)}</td>
                                                <td className="px-4 py-3 text-center">
                                                    {item.isBillable ? (
                                                        <span className="text-emerald-600 text-xs font-semibold">Yes</span>
                                                    ) : (
                                                        <span className="text-slate-400 text-xs">No</span>
                                                    )}
                                                </td>
                                                <td className="px-4 py-3 text-right text-slate-500">{formatCurrency(item.hourlyRate)}</td>
                                                <td className="px-4 py-3 text-right font-medium text-slate-700">{formatCurrency(item.costAmount)}</td>
                                                <td className="px-4 py-3">
                                                    {getStatusBadge(item.status)}
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                );
                            })
                        )}
                        <tfoot className="bg-slate-50 font-medium border-t border-slate-200">
                            <tr>
                                <td colSpan={4} className="px-4 py-3 text-right text-slate-600">Totals:</td>
                                <td className="px-4 py-3 text-center text-slate-900">
                                    {totalHours.toFixed(2)}
                                </td>
                                <td colSpan={2}></td>
                                <td className="px-4 py-3 text-right text-slate-900">
                                    {formatCurrency(totalCost)}
                                </td>
                                <td></td>
                            </tr>
                        </tfoot>
                    </table>
                </div>
            </div>
        </div>
    );
};

export default CostBreakdownTab;
