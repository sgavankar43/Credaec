import {
    startOfWeek,
    endOfWeek,
    startOfMonth,
    endOfMonth,
    startOfDay,
    endOfDay,
    subWeeks,
    subMonths,
    format,
} from 'date-fns';

export interface DateRangeInfo {
    start: Date;
    end: Date;
    label: string;
    trendLabel: string;
}

export type DateRangeValue = 'this_week' | 'last_week' | 'this_month' | 'last_month';

const weekInfo = (d: Date): DateRangeInfo => {
    const start = startOfWeek(d, { weekStartsOn: 1 });
    const end = endOfWeek(d, { weekStartsOn: 1 });
    return {
        start,
        end,
        label: `${format(start, 'MMM d')} – ${format(end, 'MMM d, yyyy')}`,
        trendLabel: 'previous week',
    };
};

const monthInfo = (d: Date): DateRangeInfo => {
    const start = startOfMonth(d);
    const end = endOfMonth(d);
    return {
        start,
        end,
        label: format(d, 'MMMM yyyy'),
        trendLabel: 'previous month',
    };
};

export const resolveDateRange = (range: string, periodsAgo = 0, now = new Date()): DateRangeInfo => {
    switch (range) {
        case 'today':
            return {
                start: startOfDay(now),
                end: endOfDay(now),
                label: format(now, 'MMM d, yyyy'),
                trendLabel: 'yesterday',
            };
        case 'last_week':
        case 'last-week':
            return weekInfo(subWeeks(now, periodsAgo + 1));
        case 'this_month':
        case 'this-month':
            return monthInfo(subMonths(now, periodsAgo));
        case 'last_month':
        case 'last-month':
            return monthInfo(subMonths(now, periodsAgo + 1));
        case 'this_week':
        case 'this-week':
        default:
            return weekInfo(subWeeks(now, periodsAgo));
    }
};
