import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Pause, Square, FileText } from 'lucide-react';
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
        <div className="sticky top-0 z-10 w-full bg-slate-900 border-b border-white/10 shadow-lg animate-in slide-in-from-top-2 duration-300">
            <div className="max-w-7xl mx-auto px-6 h-14 flex items-center justify-between">
                <div className="flex items-center space-x-6">
                    <div className="flex items-center space-x-2">
                        <div className={`h-2 w-2 rounded-full ${timer.isRunning ? 'bg-red-500 animate-pulse' : 'bg-amber-500'}`} />
                        <span className="text-xl font-mono font-bold text-white tracking-wider">{formatTime(timer.elapsedSeconds)}</span>
                    </div>

                    <div className="h-5 w-px bg-white/20" />

                    <div className="flex items-center text-sm">
                        <span className="font-semibold text-white mr-2">{timer.projectName || 'Unknown Project'}</span>
                        <span className="text-slate-400">•</span>
                        <span className="text-slate-300 ml-2">{timer.categoryId || 'Unknown Task'}</span>
                    </div>

                    <button
                        onClick={() => navigate('/employee/timer')}
                        className="text-slate-400 hover:text-white transition-colors"
                    >
                        <FileText className="h-4 w-4" />
                    </button>
                </div>

                <div className="flex items-center space-x-2">
                    {timer.isRunning && (
                        <button
                            onClick={() => timer.pause()}
                            className="px-3 py-1.5 rounded bg-amber-500/10 hover:bg-amber-500/20 text-amber-500 text-xs font-medium border border-amber-500/30 transition-colors flex items-center"
                        >
                            <Pause className="h-3 w-3 mr-1.5" /> Pause
                        </button>
                    )}
                    {timer.isPaused && (
                        <button
                            onClick={() => timer.resume()}
                            className="px-3 py-1.5 rounded bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-500 text-xs font-medium border border-emerald-500/30 transition-colors flex items-center"
                        >
                            <span className="h-3 w-3 mr-1.5">▶</span> Resume
                        </button>
                    )}
                    <button
                        onClick={() => navigate('/employee/timer')}
                        className="px-3 py-1.5 rounded bg-red-500/10 hover:bg-red-500/20 text-red-500 text-xs font-medium border border-red-500/30 transition-colors flex items-center"
                    >
                        <Square className="h-3 w-3 mr-1.5 fill-current" /> Stop
                    </button>
                </div>
            </div>
        </div>
    );
};

export default TimerBanner;
