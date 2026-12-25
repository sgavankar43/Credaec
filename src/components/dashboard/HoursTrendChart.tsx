import React, { useCallback, useState } from 'react';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import {
    eachDayOfInterval,
    endOfMonth,
    endOfWeek,
    format,
    isSameDay,
    parseISO,
    startOfMonth,
    startOfWeek,
    subWeeks,
} from 'date-fns';
import { pmsService } from '../../services/pmsService';
import type { TimeLog } from '../../types/schema';
import { useRefreshOnFocus } from '../../hooks/useRefreshOnFocus';

type TrendPeriod = 'THIS_WEEK' | 'LAST_WEEK' | 'THIS_MONTH';

const PERIOD_LABELS: Record<TrendPeriod, string> = {
    THIS_WEEK: 'This Week',
    LAST_WEEK: 'Last Week',
    THIS_MONTH: 'This Month',
};

const HoursTrendChart: React.FC = () => {
    const [logs, setLogs] = useState<TimeLog[]>([]);
    const [period, setPeriod] = useState<TrendPeriod>('THIS_WEEK');
    const [loadError, setLoadError] = useState(false);

    const load = useCallback(async () => {
        try {
            const data = await pmsService.listTimeLogs();
            setLogs(Array.isArray(data) ? data : []);
            setLoadError(false);
        } catch {
            setLoadError(true);
        }
    }, []);

    useRefreshOnFocus(load, 60000);

    const now = new Date();
    const { start, end } = (() => {
        if (period === 'LAST_WEEK') {
            const ref = subWeeks(now, 1);
            return {
                start: startOfWeek(ref, { weekStartsOn: 1 }),
                end: endOfWeek(ref, { weekStartsOn: 1 }),
            };
        }
        if (period === 'THIS_MONTH') {
            return {
                start: startOfMonth(now),
                end: endOfMonth(now),
            };
        }
        return {
            start: startOfWeek(now, { weekStartsOn: 1 }),
            end: endOfWeek(now, { weekStartsOn: 1 }),
        };
    })();

    const days = eachDayOfInterval({ start, end });

    const data = days.map(day => {
        const dayLogs = logs.filter(l => l.loggedDate && isSameDay(parseISO(l.loggedDate), day));
        const baseline = dayLogs
            .filter(l => l.workType === 'BASELINE')
            .reduce((sum, l) => sum + Number(l.hoursLogged || 0), 0);
        const changeReq = dayLogs
            .filter(l => l.workType === 'CHANGE_REQUEST')
            .reduce((sum, l) => sum + Number(l.hoursLogged || 0), 0);

        return {
            name: period === 'THIS_MONTH' ? format(day, 'd') : format(day, 'EEE'),
            baseline: Math.round(baseline * 100) / 100,
            changeReq: Math.round(changeReq * 100) / 100,
        };
    });

    const hasPeriodHours = data.some(d => d.baseline > 0 || d.changeReq > 0);

    return (
        <div className="erp-panel p-5 h-96 flex flex-col">
            <div className="flex items-center justify-between mb-4 pb-3 border-b border-rule">
                <div>
                    <h2 className="text-base font-semibold text-ink">Hours Trend ({PERIOD_LABELS[period]})</h2>
                    <p className="text-xs text-muted-ink">Baseline scope vs change request hours</p>
                </div>
                <select
                    aria-label="Hours trend period"
                    value={period}
                    onChange={e => setPeriod(e.target.value as TrendPeriod)}
                    className="erp-select text-xs w-auto"
                >
                    <option value="THIS_WEEK">This Week</option>
                    <option value="LAST_WEEK">Last Week</option>
                    <option value="THIS_MONTH">This Month</option>
                </select>
            </div>

            {loadError ? (
                <div className="flex-1 flex items-center justify-center text-sm text-error">
                    Unable to load hours trend data.
                </div>
            ) : !hasPeriodHours ? (
                <div className="flex-1 flex items-center justify-center text-sm text-muted-ink">
                    No time logs recorded for {PERIOD_LABELS[period].toLowerCase()}.
                </div>
            ) : (
                <div className="flex-1 w-full min-h-0">
                <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={data} margin={{ top: 10, right: 16, left: -12, bottom: 0 }}>
                        <defs>
                            <linearGradient id="colorBase" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="5%" stopColor="var(--color-accent)" stopOpacity={0.18} />
                                <stop offset="95%" stopColor="var(--color-accent)" stopOpacity={0} />
                            </linearGradient>
                            <linearGradient id="colorCR" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="5%" stopColor="var(--color-signal)" stopOpacity={0.18} />
                                <stop offset="95%" stopColor="var(--color-signal)" stopOpacity={0} />
                            </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="var(--color-rule)" />
                        <XAxis dataKey="name" tick={{ fontSize: 11, fill: 'var(--color-muted)' }} />
                        <YAxis tick={{ fontSize: 11, fill: 'var(--color-muted)' }} />
                        <Tooltip />
                        <Area
                            type="monotone"
                            dataKey="baseline"
                            name="Baseline Hrs"
                            stroke="var(--color-accent)"
                            fillOpacity={1}
                            fill="url(#colorBase)"
                        />
                        <Area
                            type="monotone"
                            dataKey="changeReq"
                            name="Change Request Hrs"
                            stroke="var(--color-signal)"
                            fillOpacity={1}
                            fill="url(#colorCR)"
                        />
                    </AreaChart>
                </ResponsiveContainer>
                </div>
            )}
        </div>
    );
};

export default HoursTrendChart;
