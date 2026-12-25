import React from 'react';
import { useNavigate } from 'react-router-dom';
import { FileText, Pause, Play, Square } from 'lucide-react';
import { useTimer } from '../../../hooks/useTimer';

const TimerBanner: React.FC = () => {
    const timer = useTimer();
    const navigate = useNavigate();

    const formatTime = (totalSeconds: number) => {
        const h = Math.floor(totalSeconds / 3600);
        const m = Math.floor((totalSeconds % 3600) / 60);
        const s = totalSeconds % 60;
        return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
    };

    if (!timer.isActive) return null;

    return (
        <div className="w-full bg-rail text-rail-ink border border-rail-rule rounded-card px-5 py-3 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-4 min-w-0">
                <span
                    className={`px-2 py-0.5 rounded text-xs font-medium ${
                        timer.isRunning ? 'bg-signal text-signal-ink' : 'bg-rail-hover text-rail-muted'
                    }`}
                >
                    {timer.isRunning ? 'Running' : 'Paused'}
                </span>

                <span className="text-lg font-mono font-semibold text-rail-ink num">
                    {formatTime(timer.elapsedSeconds)}
                </span>

                <div className="h-4 w-px bg-rail-rule hidden sm:block" />

                <div className="flex items-center gap-2 text-sm min-w-0 truncate">
                    <span className="font-medium text-rail-ink truncate">
                        {timer.projectCode ? `${timer.projectCode}: ` : ''}
                        {timer.projectName || 'Other'}
                    </span>
                    <span className="text-xs px-2 py-0.5 rounded bg-rail-hover text-rail-muted shrink-0">
                        {timer.taskCategoryName ? `${timer.taskCategoryName} · ` : ''}
                        {timer.workType}
                        {timer.changeTitle ? ` (${timer.changeTitle})` : ''}
                    </span>
                    <span
                        className={`text-xs px-2 py-0.5 rounded shrink-0 ${
                            timer.isBillable ? 'bg-success-soft text-success' : 'bg-rail-hover text-rail-muted'
                        }`}
                    >
                        {timer.isBillable ? 'Billable' : 'Non-billable'}
                    </span>
                </div>

                <button
                    type="button"
                    aria-label="Open timer details"
                    onClick={() => navigate('/employee/timer')}
                    className="p-1.5 rounded-input text-rail-muted hover:text-rail-ink hover:bg-rail-hover transition-colors"
                >
                    <FileText className="h-4 w-4" />
                </button>
            </div>

            <div className="flex items-center gap-2 shrink-0">
                {timer.isRunning && (
                    <button
                        type="button"
                        onClick={() => timer.pause()}
                        className="px-3 py-1.5 rounded-input bg-rail-hover hover:bg-rail-active text-signal text-xs font-medium border border-rail-rule transition-colors flex items-center gap-1.5"
                    >
                        <Pause className="h-3.5 w-3.5" />
                        <span>Pause</span>
                    </button>
                )}
                {timer.isPaused && (
                    <button
                        type="button"
                        onClick={() => timer.resume()}
                        className="px-3 py-1.5 rounded-input bg-rail-hover hover:bg-rail-active text-rail-ink text-xs font-medium border border-rail-rule transition-colors flex items-center gap-1.5"
                    >
                        <Play className="h-3.5 w-3.5" />
                        <span>Resume</span>
                    </button>
                )}
                <button
                    type="button"
                    onClick={() => navigate('/employee/timer')}
                    className="px-3 py-1.5 rounded-input bg-error text-accent-foreground text-xs font-medium hover:opacity-90 transition-opacity flex items-center gap-1.5"
                >
                    <Square className="h-3 w-3 fill-current" />
                    <span>Stop</span>
                </button>
            </div>
        </div>
    );
};

export default TimerBanner;
