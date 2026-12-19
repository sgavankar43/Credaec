import React, { createContext, useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '../hooks/useAuth';
import { timerService, type ActiveTimer, type TimeLog } from '../services/timerService';
import type { WorkType } from '../types/schema';

interface TimerState {
    isActive: boolean;
    isRunning: boolean;
    isPaused: boolean;
    elapsedSeconds: number;
    baseElapsedMs: number;
    syncedAtMs: number;
    projectId: string;
    projectCode: string;
    projectName: string;
    clientName: string;
    workType: WorkType;
    changeRequestId: string | null;
    changeTitle: string | null;
    startTime: string | null;
    accumulatedSeconds: number;
}

interface StartTimerArgs {
    projectId: string;
    workType?: WorkType;
    changeRequestId?: string | null;
    notes?: string;
}

interface TimerActions {
    start: (args: StartTimerArgs) => Promise<ActiveTimer | null>;
    pause: () => Promise<void>;
    resume: () => Promise<void>;
    stop: (notes?: string) => Promise<TimeLog | null>;
    refresh: () => void;
}

const TimerContext = createContext<(TimerState & TimerActions) | null>(null);

const IDLE_STATE: TimerState = {
    isActive: false,
    isRunning: false,
    isPaused: false,
    elapsedSeconds: 0,
    baseElapsedMs: 0,
    syncedAtMs: 0,
    projectId: '',
    projectCode: '',
    projectName: '',
    clientName: '',
    workType: 'BASELINE',
    changeRequestId: null,
    changeTitle: null,
    startTime: null,
    accumulatedSeconds: 0,
};

export const TimerProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const { user } = useAuth();
    const [state, setState] = useState<TimerState>(IDLE_STATE);
    const stateRef = useRef(state);

    useEffect(() => {
        stateRef.current = state;
    });

    const buildState = useCallback((timer: ActiveTimer): TimerState => {
        const baseElapsedMs = typeof timer.elapsedMs === 'number'
            ? timer.elapsedMs
            : (timer.elapsedSeconds || 0) * 1000;
        return {
            isActive: true,
            isRunning: timer.status === 'RUNNING',
            isPaused: timer.status === 'PAUSED',
            elapsedSeconds: Math.floor(baseElapsedMs / 1000),
            baseElapsedMs,
            syncedAtMs: Date.now(),
            projectId: timer.projectId || '',
            projectCode: timer.projectCode || '',
            projectName: timer.projectTitle || timer.projectId || '',
            clientName: timer.clientName || '',
            workType: timer.workType || 'BASELINE',
            changeRequestId: timer.changeRequestId || null,
            changeTitle: timer.changeRequestTitle ?? timer.changeTitle ?? null,
            startTime: timer.startTime || null,
            accumulatedSeconds: timer.accumulatedSeconds || 0,
        };
    }, []);

    const fetchFromServer = useCallback(async () => {
        if (!user) return;
        try {
            const timer = await timerService.getActiveTimer(user.id);
            setState(timer ? buildState(timer) : IDLE_STATE);
        } catch (err) {
            console.error('Failed to sync timer with server:', err);
        }
    }, [user, buildState]);

    useEffect(() => {
        fetchFromServer();
    }, [fetchFromServer]);

    useEffect(() => {
        if (!user) return;
        const interval = setInterval(fetchFromServer, 10000);
        return () => clearInterval(interval);
    }, [user, fetchFromServer]);

    useEffect(() => {
        if (!state.isRunning) return;
        const anchorMs = state.baseElapsedMs;
        const anchorAt = state.syncedAtMs;

        const tick = () => {
            const elapsed = anchorMs + (Date.now() - anchorAt);
            setState(prev => (
                prev.isRunning && prev.baseElapsedMs === anchorMs && prev.syncedAtMs === anchorAt
                    ? { ...prev, elapsedSeconds: Math.floor(elapsed / 1000) }
                    : prev
            ));
        };

        tick();
        const interval = window.setInterval(tick, 250);
        return () => clearInterval(interval);
    }, [state.isRunning, state.baseElapsedMs, state.syncedAtMs]);

    const start = useCallback(async (args: StartTimerArgs): Promise<ActiveTimer | null> => {
        if (!user) return null;
        const workType = args.workType || 'BASELINE';
        const changeRequestId = workType === 'CHANGE_REQUEST' ? (args.changeRequestId || null) : null;
        const current = stateRef.current;

        try {
            let updated: ActiveTimer;
            if (
                current.isPaused &&
                current.projectId === args.projectId &&
                current.workType === workType &&
                (current.changeRequestId || null) === changeRequestId
            ) {
                updated = await timerService.resumeTimer(user.id);
            } else {
                updated = await timerService.startTimer({
                    projectId: args.projectId,
                    workType,
                    changeRequestId,
                    notes: args.notes,
                });
            }
            setState(buildState(updated));
            return updated;
        } catch (err) {
            console.error('Failed to start timer:', err);
            return null;
        }
    }, [user, buildState]);

    const pause = useCallback(async () => {
        if (!user) return;
        try {
            const updated = await timerService.pauseTimer(user.id);
            setState(buildState(updated));
        } catch (err) {
            console.error('Failed to pause timer:', err);
        }
    }, [user, buildState]);

    const resume = useCallback(async () => {
        if (!user) return;
        try {
            const updated = await timerService.resumeTimer(user.id);
            setState(buildState(updated));
        } catch (err) {
            console.error('Failed to resume timer:', err);
        }
    }, [user, buildState]);

    const stop = useCallback(async (notes?: string): Promise<TimeLog | null> => {
        if (!user) return null;
        try {
            const entry = await timerService.stopTimer(user.id, notes);
            setState(IDLE_STATE);
            return entry && 'id' in entry ? entry : null;
        } catch (err) {
            console.error('Failed to stop timer:', err);
            return null;
        }
    }, [user]);

    const refresh = useCallback(() => {
        fetchFromServer();
    }, [fetchFromServer]);

    return (
        <TimerContext.Provider value={{
            ...state,
            start,
            pause,
            resume,
            stop,
            refresh,
        }}>
            {children}
        </TimerContext.Provider>
    );
};

export default TimerContext;
