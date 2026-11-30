import React, { useEffect, useState } from 'react';
import { PauseCircle, MonitorPlay, Clock, Pause, Play } from 'lucide-react';
import { timerService, type ActiveTimer } from '../../../services/timerService';
import { apiClient } from '../../../services/apiClient';
import { useToast } from '../../../hooks/useToast';

interface LiveTimer extends ActiveTimer {
    projectName: string;
    categoryName: string;
}

const LiveTrackingTab: React.FC = () => {
    const [liveTimers, setLiveTimers] = useState<LiveTimer[]>([]);
    const { success } = useToast();

    useEffect(() => {
        let cancelled = false;

        const fetchTimers = async () => {
            try {
                const [timers, projects, categories] = await Promise.all([
                    timerService.getAllActiveTimers(),
                    apiClient.get<{ id: string; name: string }[]>('/projects'),
                    apiClient.get<{ id: string; name: string }[]>('/categories'),
                ]);

                if (cancelled) return;

                const enriched = timers.map(timer => {
                    const project = projects.find(p => p.id === timer.projectId);
                    const category = categories.find(c => c.id === timer.categoryId);
                    return {
                        ...timer,
                        projectName: project?.name || 'Unknown Project',
                        categoryName: category?.name || timer.categoryId,
                    };
                });
                setLiveTimers(enriched);
            } catch {
                if (!cancelled) setLiveTimers([]);
            }
        };

        fetchTimers();
        const interval = setInterval(fetchTimers, 5000);

        return () => {
            cancelled = true;
            clearInterval(interval);
        };
    }, []);

    const handleForceStop = async (timer: LiveTimer) => {
        try {
            await timerService.stopTimer(timer.userId);
            setLiveTimers(prev => prev.filter(t => t.userId !== timer.userId));
            success(`Timer for ${timer.userName} stopped. A draft entry was saved.`);
        } catch {
            // silently fail
        }
    };

    const formatElapsed = (seconds: number) => {
        const h = Math.floor(seconds / 3600);
        const m = Math.floor((seconds % 3600) / 60);
        const s = seconds % 60;
        return `${h}h ${m.toString().padStart(2, '0')}m ${s.toString().padStart(2, '0')}s`;
    };

    return (
        <div className="p-6">
            {liveTimers.length > 0 ? (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {liveTimers.map((timer) => (
                        <div key={timer.userId} className="bg-white border border-blue-200 rounded-xl p-4 shadow-sm relative overflow-hidden animate-in fade-in zoom-in-95 duration-300">
                            <div className="absolute top-0 right-0 p-2">
                                {timer.status === 'RUNNING' ? (
                                    <span className="inline-flex items-center px-2 py-1 rounded-full text-[10px] font-bold bg-blue-100 text-blue-700 animate-pulse">
                                        <span className="w-1.5 h-1.5 bg-blue-600 rounded-full mr-1.5"></span>
                                        LIVE
                                    </span>
                                ) : (
                                    <span className="inline-flex items-center px-2 py-1 rounded-full text-[10px] font-bold bg-amber-100 text-amber-700">
                                        <Pause className="w-3 h-3 mr-1" /> PAUSED
                                    </span>
                                )}
                            </div>

                            <div className="flex items-center gap-3 mb-3">
                                <div className="h-10 w-10 rounded-full bg-slate-100 flex items-center justify-center text-slate-600 font-bold border border-slate-200">
                                    {timer.userName.substring(0, 2).toUpperCase()}
                                </div>
                                <div>
                                    <h4 className="text-sm font-bold text-slate-900">{timer.userName}</h4>
                                    <p className="text-xs text-slate-500 flex items-center gap-1">
                                        <Clock className="w-3 h-3" /> Since {timer.startTime ? new Date(timer.startTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '-'}
                                    </p>
                                </div>
                            </div>

                            <div className="space-y-2 mb-4">
                                <div>
                                    <div className="text-xs text-slate-500 uppercase font-semibold">Project</div>
                                    <div className="text-sm font-medium text-slate-900 truncate">{timer.projectName}</div>
                                </div>
                                <div>
                                    <div className="text-xs text-slate-500 uppercase font-semibold">Task</div>
                                    <div className="text-sm text-slate-700">{timer.categoryName}</div>
                                </div>
                            </div>

                            <div className="pt-3 border-t border-slate-100 flex justify-between items-center">
                                <div className="text-lg font-mono font-bold text-blue-600 flex items-center gap-2">
                                    {formatElapsed(timer.elapsedSeconds)}
                                    {timer.status === 'RUNNING' && <Play className="w-3 h-3 text-blue-400" />}
                                </div>
                                <button
                                    onClick={() => handleForceStop(timer)}
                                    className="text-xs bg-rose-50 text-rose-600 px-3 py-1.5 rounded-lg font-medium border border-rose-100 hover:bg-rose-100 transition-colors flex items-center gap-1"
                                >
                                    <PauseCircle className="w-3.5 h-3.5" /> Force Stop
                                </button>
                            </div>
                        </div>
                    ))}
                </div>
            ) : (
                <div className="flex flex-col items-center justify-center py-16 text-slate-400">
                    <MonitorPlay className="w-16 h-16 mb-4 opacity-20" />
                    <h3 className="text-lg font-medium text-slate-600">No Active Timers</h3>
                    <p className="text-sm mt-1">Everyone is currently offline or idle.</p>
                </div>
            )}
        </div>
    );
};

export default LiveTrackingTab;
