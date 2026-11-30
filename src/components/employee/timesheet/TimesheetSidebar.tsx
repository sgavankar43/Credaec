import React from 'react';
import { CheckCircle2, AlertCircle } from 'lucide-react';
import { formatDuration } from '../../../lib/duration';

interface WeeklySummaryCardProps {
    totalHours: number;
    billableHours: number;
    expectedHours: number;
    daysWorked?: number;
}

export const WeeklySummaryCard: React.FC<WeeklySummaryCardProps> = ({ totalHours, billableHours, expectedHours, daysWorked }) => {
    // Calculate percentages
    const percentage = Math.round((totalHours / expectedHours) * 100) || 0;
    const billablePercentage = Math.round((billableHours / totalHours) * 100) || 0;
    const nonBillableHours = totalHours - billableHours;
    const nonBillablePercentage = 100 - billablePercentage;

    return (
        <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden mb-6">
            <div className="px-5 py-4 border-b border-slate-100">
                <h3 className="font-semibold text-slate-900">Weekly Summary</h3>
            </div>
            <div className="p-5">
                <div className="flex items-baseline justify-between mb-4">
                    <span className="text-3xl font-bold text-slate-900 tabular-nums">{formatDuration(totalHours * 3600)}</span>
                    <span className="text-xs font-medium text-emerald-600 bg-emerald-50 px-2 py-1 rounded-full border border-emerald-100">
                        {percentage}% of Target
                    </span>
                </div>

                <div className="space-y-3">
                    <div className="flex justify-between text-sm">
                        <span className="text-slate-500">Billable</span>
                        <span className="font-medium text-slate-900 tabular-nums">{formatDuration(billableHours * 3600)}</span>
                    </div>
                    <div className="w-full bg-slate-100 rounded-full h-1.5 overflow-hidden">
                        <div className="bg-emerald-500 h-1.5 rounded-full" style={{ width: `${billablePercentage}%` }}></div>
                    </div>

                    <div className="flex justify-between text-sm pt-2">
                        <span className="text-slate-500">Non-Billable</span>
                        <span className="font-medium text-slate-900 tabular-nums">{formatDuration(nonBillableHours * 3600)}</span>
                    </div>
                    <div className="w-full bg-slate-100 rounded-full h-1.5 overflow-hidden">
                        <div className="bg-slate-400 h-1.5 rounded-full" style={{ width: `${nonBillablePercentage}%` }}></div>
                    </div>
                </div>

                <div className="mt-6 pt-4 border-t border-slate-100 grid grid-cols-2 gap-4 text-center">
                    <div>
                        <div className="text-xs text-slate-500">Days Worked</div>
                        <div className="font-semibold text-slate-900">{daysWorked ?? 0}</div>
                    </div>
                    <div>
                        <div className="text-xs text-slate-500">Billable %</div>
                        <div className="font-semibold text-slate-900">{billablePercentage}%</div>
                    </div>
                </div>
            </div>
        </div>
    );
};

interface ValidationChecklistProps {
    errors: string[];
    warnings: string[];
}

export const ValidationChecklist: React.FC<ValidationChecklistProps> = ({ errors }) => {
    return (
        <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100">
                <h3 className="font-semibold text-slate-900 text-sm">Submission Checklist</h3>
            </div>
            <div className="p-5 space-y-3">
                <div className="flex items-center text-sm text-slate-600">
                    <CheckCircle2 className="h-4 w-4 text-emerald-500 mr-2" />
                    All entries added
                </div>
                <div className="flex items-center text-sm text-slate-600">
                    {errors.length === 0 ? (
                        <>
                            <CheckCircle2 className="h-4 w-4 text-emerald-500 mr-2" />
                            All entries valid
                        </>
                    ) : (
                        <>
                            <AlertCircle className="h-4 w-4 text-rose-500 mr-2" />
                            {errors.length} issue{errors.length === 1 ? '' : 's'} to fix
                        </>
                    )}
                </div>
                <div className="flex items-center text-sm text-slate-600">
                    <CheckCircle2 className="h-4 w-4 text-emerald-500 mr-2" />
                    No time overlaps
                </div>

                <button className="w-full mt-2 py-2 text-xs font-medium text-blue-600 border border-blue-200 rounded-lg hover:bg-blue-50 transition-colors">
                    Run Validation Check
                </button>
            </div>
        </div>
    );
};
