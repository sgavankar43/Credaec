import React, { useEffect, useState } from 'react';
import { Clock, CheckCircle2, PieChart, Briefcase } from 'lucide-react';
import { apiClient } from '../../../services/apiClient';
import { isWithinInterval, parseISO } from 'date-fns';
import { resolveDateRange } from '../../../utils/dateRange';
import type { TimeEntry } from '../../../types/schema';
import { durationToSeconds } from '../../../lib/duration';

interface TimesheetSummaryCardsProps {
    dateRange: string;
}

const TimesheetSummaryCards: React.FC<TimesheetSummaryCardsProps> = ({ dateRange }) => {
    const [stats, setStats] = useState({
        totalHours: 0,
        billableHours: 0,
        nonBillableHours: 0,
        billablePercentage: 0,
        pendingApproval: 0,
        weekOverWeekTrend: 0,
        trendLabel: 'previous week'
    });

    useEffect(() => {
        const calculateStats = async () => {
            const allEntries = await apiClient.get<TimeEntry[]>('/entries');

            const current = resolveDateRange(dateRange);
            const previous = resolveDateRange(dateRange, 1);

            let currentTotalSeconds = 0;
            let lastTotalSeconds = 0;
            let currentBillableSeconds = 0;
            let currentPending = 0;

            allEntries.forEach(entry => {
                const entryDate = parseISO(entry.date);
                const seconds = durationToSeconds(entry);

                if (isWithinInterval(entryDate, { start: current.start, end: current.end })) {
                    currentTotalSeconds += seconds;
                    if (entry.isBillable) currentBillableSeconds += seconds;

                    if (entry.status === 'SUBMITTED') {
                        currentPending++;
                    }
                }

                if (isWithinInterval(entryDate, { start: previous.start, end: previous.end })) {
                    lastTotalSeconds += seconds;
                }
            });

            const totalHours = currentTotalSeconds / 3600;
            const billableHours = currentBillableSeconds / 3600;
            const nonBillableHours = totalHours - billableHours;
            const percentage = currentTotalSeconds > 0 ? (currentBillableSeconds / currentTotalSeconds) * 100 : 0;

            const trend = lastTotalSeconds > 0
                ? ((currentTotalSeconds - lastTotalSeconds) / lastTotalSeconds) * 100
                : 0;

            setStats({
                totalHours,
                billableHours,
                nonBillableHours,
                billablePercentage: percentage,
                pendingApproval: currentPending,
                weekOverWeekTrend: trend,
                trendLabel: current.trendLabel
            });
        };

        calculateStats();
        const interval = setInterval(calculateStats, 2000);
        return () => clearInterval(interval);

    }, [dateRange]);

    return (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4 mb-6">

            {/* Total Hours */}
            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm relative overflow-hidden group hover:border-blue-300 transition-all">
                <div className="absolute right-0 top-0 p-3 opacity-10 group-hover:opacity-20 transition-opacity">
                    <Clock className="w-12 h-12 text-blue-600" />
                </div>
                <p className="text-slate-500 text-xs font-semibold uppercase tracking-wider mb-1">Total Hours</p>
                <h3 className="text-2xl font-bold text-slate-900">{stats.totalHours.toFixed(2)} <span className="text-sm font-normal text-slate-400">h</span></h3>
                <div className={`mt-2 flex items-center text-xs font-medium ${stats.weekOverWeekTrend >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                    {stats.weekOverWeekTrend >= 0 ? '+' : ''}{stats.weekOverWeekTrend.toFixed(0)}% <span className="text-slate-400 ml-1 font-normal">vs {stats.trendLabel}</span>
                </div>
            </div>

            {/* Billable Hours */}
            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm relative overflow-hidden group hover:border-emerald-300 transition-all">
                <div className="absolute right-0 top-0 p-3 opacity-10 group-hover:opacity-20 transition-opacity">
                    <Briefcase className="w-12 h-12 text-emerald-600" />
                </div>
                <p className="text-slate-500 text-xs font-semibold uppercase tracking-wider mb-1">Billable Hours</p>
                <h3 className="text-2xl font-bold text-slate-900">{stats.billableHours.toFixed(2)} <span className="text-sm font-normal text-slate-400">h</span></h3>
                <div className="w-full bg-slate-100 h-1.5 rounded-full mt-3 overflow-hidden">
                    <div className="bg-emerald-500 h-full rounded-full" style={{ width: `${Math.min(stats.billablePercentage, 100)}%` }}></div>
                </div>
            </div>

            {/* Billable % */}
            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm relative overflow-hidden group hover:border-indigo-300 transition-all">
                <div className="absolute right-0 top-0 p-3 opacity-10 group-hover:opacity-20 transition-opacity">
                    <PieChart className="w-12 h-12 text-indigo-600" />
                </div>
                <p className="text-slate-500 text-xs font-semibold uppercase tracking-wider mb-1">Billable %</p>
                <h3 className="text-2xl font-bold text-indigo-600">{stats.billablePercentage.toFixed(1)}%</h3>
                <p className="text-xs text-slate-400 mt-1">Target: 75%</p>
            </div>

            {/* Non-Billable */}
            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm group hover:border-slate-300 transition-all">
                <p className="text-slate-500 text-xs font-semibold uppercase tracking-wider mb-1">Non-Billable</p>
                <h3 className="text-2xl font-bold text-slate-700">{stats.nonBillableHours.toFixed(2)} <span className="text-sm font-normal text-slate-400">h</span></h3>
                <p className="text-xs text-slate-400 mt-2">Internal meetings, training</p>
            </div>

            {/* Pending Approvals */}
            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm relative overflow-hidden group hover:border-amber-300 transition-all">
                <div className="absolute right-0 top-0 p-3 opacity-10 group-hover:opacity-20 transition-opacity">
                    <CheckCircle2 className="w-12 h-12 text-amber-500" />
                </div>
                <p className="text-slate-500 text-xs font-semibold uppercase tracking-wider mb-1">Pending Approval</p>
                <h3 className="text-2xl font-bold text-amber-500">{stats.pendingApproval} <span className="text-sm font-normal text-slate-400">Items</span></h3>
                <p className="text-xs text-slate-400 mt-2">Requires PM/Admin review</p>
            </div>

        </div>
    );
};

export default TimesheetSummaryCards;
