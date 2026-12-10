import React from 'react';
import { Clock } from 'lucide-react';
import { formatDuration } from '../../../lib/duration';

interface TodaySummaryCardProps {
    dailyTotalSeconds: number;
    baselineSeconds: number;
    changeRequestSeconds: number;
    sessionCount?: number;
}

const GOAL_SECONDS = 8 * 3600;

const TodaySummaryCard: React.FC<TodaySummaryCardProps> = ({
    dailyTotalSeconds,
    baselineSeconds,
    changeRequestSeconds,
    sessionCount = 0,
}) => {
    const progress = Math.min((dailyTotalSeconds / GOAL_SECONDS) * 100, 100);
    const onTarget = dailyTotalSeconds >= GOAL_SECONDS * 0.9;

    return (
        <div className="erp-panel p-5 mb-6">
            <div className="flex items-center justify-between pb-3 mb-4 border-b border-rule">
                <h3 className="text-base font-semibold text-ink flex items-center gap-2">
                    <Clock className="h-4 w-4 text-muted-ink" />
                    <span>Today Summary</span>
                </h3>
            </div>

            <div className="flex items-center justify-between mb-3">
                <span className="text-3xl font-semibold text-ink num">{formatDuration(dailyTotalSeconds)}</span>
                <div className="text-right">
                    <div className={`text-xs font-medium ${onTarget ? 'text-success' : 'text-warning'}`}>
                        {onTarget ? 'On target' : 'In progress'}
                    </div>
                    <div className="text-xs text-muted-ink num">
                        {sessionCount} {sessionCount === 1 ? 'session' : 'sessions'} logged
                    </div>
                </div>
            </div>

            <div className="h-1.5 w-full bg-paper-3 rounded-full overflow-hidden mb-4">
                <div
                    className={`h-full rounded-full ${onTarget ? 'bg-success' : 'bg-accent'}`}
                    style={{ width: `${progress}%` }}
                />
            </div>

            <div className="grid grid-cols-2 gap-4 pt-4 border-t border-rule">
                <div>
                    <div className="text-xs text-muted-ink mb-0.5">Baseline Scope</div>
                    <div className="font-semibold text-ink num">{formatDuration(baselineSeconds)}</div>
                </div>
                <div>
                    <div className="text-xs text-muted-ink mb-0.5">Change Requests</div>
                    <div className="font-semibold text-ink num">{formatDuration(changeRequestSeconds)}</div>
                </div>
            </div>
        </div>
    );
};

export default TodaySummaryCard;
