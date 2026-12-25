import React from 'react';
import { Play, Pause, Square } from 'lucide-react';
import { cn } from '../../../lib/utils';

interface LiveTimerCardProps {
    isRunning: boolean;
    isPaused?: boolean;
    elapsedSeconds: number;
    project?: string;
    task?: string;
    isBillable?: boolean;
    onStart: () => void;
    onPause: () => void;
    onStop: () => void;
    disabled?: boolean;
}

const LiveTimerCard: React.FC<LiveTimerCardProps> = ({
    isRunning,
    isPaused,
    elapsedSeconds,
    project,
    task,
    isBillable = true,
    onStart,
    onPause,
    onStop,
    disabled
}) => {
    const formatTime = (totalSeconds: number) => {
        const h = Math.floor(totalSeconds / 3600).toString().padStart(2, '0');
        const m = Math.floor((totalSeconds % 3600) / 60).toString().padStart(2, '0');
        const s = (totalSeconds % 60).toString().padStart(2, '0');
        return `${h}:${m}:${s}`;
    };

    return (
        <div className="erp-panel overflow-hidden mb-6">
            <div className="p-8 flex flex-col items-center justify-center bg-paper">
                <div className={cn(
                    "mb-5 px-3 py-1 rounded text-xs font-medium border",
                    isRunning
                        ? "bg-success-soft text-success border-success/30"
                        : isPaused
                            ? "bg-warning-soft text-warning border-warning/30"
                            : "bg-paper-2 text-muted-ink border-rule"
                )}>
                    {isRunning ? "Running" : isPaused ? "Paused" : "Ready"}
                </div>

                <div className="text-6xl sm:text-7xl font-mono font-semibold text-ink num mb-8">
                    {formatTime(elapsedSeconds)}
                </div>

                <div className="flex items-center gap-5">
                    {!isRunning ? (
                        <button
                            type="button"
                            aria-label="Start or resume timer"
                            onClick={() => onStart()}
                            disabled={disabled}
                            className={cn(
                                "h-14 w-14 rounded-full flex items-center justify-center text-accent-foreground transition-colors active:translate-y-px",
                                disabled
                                    ? "bg-paper-3 cursor-not-allowed text-muted-ink opacity-55"
                                    : "bg-accent hover:bg-accent-hover"
                            )}
                        >
                            <Play className="h-6 w-6 ml-0.5" />
                        </button>
                    ) : (
                        <button
                            type="button"
                            aria-label="Pause timer"
                            onClick={onPause}
                            className="h-14 w-14 rounded-full bg-signal hover:opacity-90 text-signal-ink flex items-center justify-center transition-opacity active:translate-y-px"
                        >
                            <Pause className="h-6 w-6" />
                        </button>
                    )}

                    <button
                        type="button"
                        aria-label="Stop timer"
                        onClick={onStop}
                        disabled={elapsedSeconds === 0}
                        className={cn(
                            "h-12 w-12 rounded-full border flex items-center justify-center transition-colors",
                            elapsedSeconds === 0
                                ? "border-rule text-rule-2 cursor-not-allowed opacity-55"
                                : "border-rule-2 text-ink-2 hover:border-error hover:bg-error-soft hover:text-error"
                        )}
                    >
                        <Square className="h-4 w-4 fill-current" />
                    </button>
                </div>

                {(elapsedSeconds > 0 || isRunning) && (
                    <div className="mt-7 flex flex-wrap items-center gap-2.5 text-sm text-ink bg-paper-2 px-4 py-2 rounded-input border border-rule">
                        <span className="font-semibold">{project || "Select project"}</span>
                        <span className="text-muted-ink">|</span>
                        <span className="text-ink-2">{task || "Select category"}</span>
                        <span className={cn(
                            'text-xs font-medium px-2 py-0.5 rounded',
                            isBillable ? 'bg-success-soft text-success' : 'bg-paper-3 text-ink-2',
                        )}>
                            {isBillable ? 'Billable' : 'Non-billable'}
                        </span>
                    </div>
                )}

                <p className="mt-5 text-xs text-muted-ink">
                    Time is saved automatically when you stop the timer.
                </p>
            </div>
        </div>
    );
};

export default LiveTimerCard;
