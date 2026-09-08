import React from 'react';
import { Briefcase, TrendingUp, DollarSign } from 'lucide-react';

export interface ProjectCosting {
    id: string;
    projectName: string;
    clientName: string;
    budgetHours: number;
    actualHours: number;
    billableHours: number;
    employeeCost: number;
    estBilling: number; // Billable hours * Rate
}

interface ProjectCostingTabProps {
    data: ProjectCosting[];
}

const ProjectCostingTab: React.FC<ProjectCostingTabProps> = ({ data }) => {

    const formatCurrency = (amount: number) => {
        return new Intl.NumberFormat('en-US', {
            style: 'currency',
            currency: 'USD',
            maximumFractionDigits: 0
        }).format(amount);
    };

    const totalCost = data.reduce((acc, curr) => acc + curr.employeeCost, 0);
    const totalBilling = data.reduce((acc, curr) => acc + curr.estBilling, 0);

    return (
        <div className="space-y-6">

            {/* Project Cost KPIs */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex items-center">
                    <div className="p-3 bg-blue-50 text-blue-600 rounded-lg mr-4">
                        <Briefcase className="h-6 w-6" />
                    </div>
                    <div>
                        <p className="text-sm text-slate-500 font-medium">Total Projects</p>
                        <p className="text-xl font-bold text-slate-900">{data.length}</p>
                    </div>
                </div>
                <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex items-center">
                    <div className="p-3 bg-indigo-50 text-indigo-600 rounded-lg mr-4">
                        <TrendingUp className="h-6 w-6" />
                    </div>
                    <div>
                        <p className="text-sm text-slate-500 font-medium">Total Employee Cost</p>
                        <p className="text-xl font-bold text-slate-900">{formatCurrency(totalCost)}</p>
                    </div>
                </div>
                <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex items-center">
                    <div className="p-3 bg-emerald-50 text-emerald-600 rounded-lg mr-4">
                        <DollarSign className="h-6 w-6" />
                    </div>
                    <div>
                        <p className="text-sm text-slate-500 font-medium">Est. Revenue</p>
                        <p className="text-xl font-bold text-slate-900">{formatCurrency(totalBilling)}</p>
                    </div>
                </div>
            </div>

            {/* Project Table */}
            <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
                <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm whitespace-nowrap">
                        <thead className="bg-slate-50 text-slate-500 font-medium border-b border-slate-200">
                            <tr>
                                <th className="px-4 py-3">Project</th>
                                <th className="px-4 py-3">Client</th>
                                <th className="px-4 py-3 text-center">Budget Hrs</th>
                                <th className="px-4 py-3 text-center">Actual Hrs</th>
                                <th className="px-4 py-3 text-center">Billable Hrs</th>
                                <th className="px-4 py-3 text-right">Employee Cost</th>
                                <th className="px-4 py-3 text-right">Est. Billing</th>
                                <th className="px-4 py-3 text-right">Profit Est.</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {data.map((item) => {
                                const profit = item.estBilling - item.employeeCost;
                                const budgetUsage = item.budgetHours > 0 ? Math.round((item.actualHours / item.budgetHours) * 100) : 0;
                                return (
                                    <tr key={item.id} className="hover:bg-slate-50 transition-colors">
                                        <td className="px-4 py-3 font-medium text-slate-900">{item.projectName}</td>
                                        <td className="px-4 py-3 text-slate-600">{item.clientName}</td>
                                        <td className="px-4 py-3 text-center text-slate-500">
                                            {item.budgetHours || '—'}
                                            {item.budgetHours > 0 && (
                                                <span className="block text-xs text-slate-400">{budgetUsage}% used</span>
                                            )}
                                        </td>
                                        <td className="px-4 py-3 text-center font-medium text-slate-700">{item.actualHours}</td>
                                        <td className="px-4 py-3 text-center text-emerald-600 font-medium">{item.billableHours}</td>
                                        <td className="px-4 py-3 text-right text-slate-600">{formatCurrency(item.employeeCost)}</td>
                                        <td className="px-4 py-3 text-right text-slate-600">{formatCurrency(item.estBilling)}</td>
                                        <td className="px-4 py-3 text-right font-bold bg-emerald-50/30">
                                            <span className={profit >= 0 ? 'text-emerald-600' : 'text-rose-600'}>
                                                {formatCurrency(profit)}
                                            </span>
                                        </td>
                                    </tr>
                                );
                            })}
                            {data.length === 0 && (
                                <tr>
                                    <td colSpan={8} className="px-4 py-12 text-center text-slate-400">
                                        <p>No projects match the current filters.</p>
                                        <p className="text-sm mt-2">Adjust filters or log time against projects.</p>
                                    </td>
                                </tr>
                            )}
                        </tbody>
                        {data.length > 0 && (
                            <tfoot className="bg-slate-50 border-t border-slate-200 font-semibold text-slate-900">
                                <tr>
                                    <td className="px-4 py-3" colSpan={5}>Totals</td>
                                    <td className="px-4 py-3 text-right">{formatCurrency(totalCost)}</td>
                                    <td className="px-4 py-3 text-right">{formatCurrency(totalBilling)}</td>
                                    <td className="px-4 py-3 text-right">
                                        <span className={totalBilling - totalCost >= 0 ? 'text-emerald-600' : 'text-rose-600'}>
                                            {formatCurrency(totalBilling - totalCost)}
                                        </span>
                                    </td>
                                </tr>
                            </tfoot>
                        )}
                    </table>
                </div>
            </div>
        </div>
    );
};

export default ProjectCostingTab;
