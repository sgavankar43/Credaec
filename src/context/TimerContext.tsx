import React, { createContext, useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '../hooks/useAuth';
import { timerService, type ActiveTimer, type TimeEntry } from '../services/timerService';
import { apiClient } from '../services/apiClient';

interface TimerState {
    isActive: boolean;
    isRunning: boolean;
    isPaused: boolean;
    elapsedSeconds: number;
    baseElapsedMs: number;
    syncedAtMs: number;
    projectId: string;
    categoryId: string;
    projectName: string;
    startTime: string | null;
    accumulatedSeconds: number;
}

interface TimerActions {
    start: (projectId: string, categoryId: string) => Promise<ActiveTimer | null>;
    pause: () => Promise<void>;
    resume: () => Promise<void>;
    stop: (notes?: string) => Promise<TimeEntry | null>;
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
    categoryId: '',
    projectName: '',
    startTime: null,
    accumulatedSeconds: 0,
};

interface NameMaps {
    projects: Map<string, string>;
    categories: Map<string, string>;
}

export const TimerProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const { user } = useAuth();
    const [state, setState] = useState<TimerState>(IDLE_STATE);
    const stateRef = useRef(state);

    useEffect(() => {
        stateRef.current = state;
    });
    const namesRef = useRef<NameMaps>({ projects: new Map(), categories: new Map() });

    const fetchNames = useCallback(async () => {
        try {
            const [projects, categories] = await Promise.all([
                apiClient.get<{ id: string; name: string }[]>('/projects'),
                apiClient.get<{ id: string; name: string }[]>('/categories'),
            ]);
            const pMap = new Map(projects.map(p => [p.id, p.name]));
            const cMap = new Map(categories.map(c => [c.id, c.name]));
            namesRef.current = { projects: pMap, categories: cMap };
            return { projects: pMap, categories: cMap };
        } catch {
            return namesRef.current;
        }
    }, []);

    // Anchor the display to the server-reported elapsed value + the local receipt time.
    // This makes the clock immune to client/server clock offsets (no fast/slow ticking).
    const buildState = useCallback((timer: ActiveTimer, names: NameMaps): TimerState => {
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
            categoryId: timer.categoryId || '',
            projectName: names.projects.get(timer.projectId) || timer.projectId || '',
            startTime: timer.startTime || null,
            accumulatedSeconds: timer.accumulatedSeconds || 0,
        };
    }, []);

    const fetchFromServer = useCallback(async () => {
        if (!user) return;
        try {
            const [timer, names] = await Promise.all([
                timerService.getActiveTimer(user.id),
                fetchNames(),
            ]);
            if (timer) {
                setState(buildState(timer, names));
            } else {
                setState(IDLE_STATE);
            }
        } catch (err) {
            console.error('Failed to sync timer with server:', err);
        }
    }, [user, fetchNames, buildState]);

    // Initial fetch on mount / user change
    useEffect(() => {
        fetchFromServer();
    }, [fetchFromServer]);

    // Poll server every 10s to sync cross-device changes
    useEffect(() => {
        if (!user) return;
        const interval = setInterval(fetchFromServer, 10000);
        return () => clearInterval(interval);
    }, [user, fetchFromServer]);

    // Local ticking — derived from the anchored server elapsed, never from wall-clock delta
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

    const start = useCallback(async (projectId: string, categoryId: string): Promise<ActiveTimer | null> => {
        if (!user) return null;
        const current = stateRef.current;

        try {
            let updated: ActiveTimer;
            if (current.isPaused && current.projectId === projectId && current.categoryId === categoryId) {
                updated = await timerService.resumeTimer(user.id);
            } else {
                updated = await timerService.startTimer(user.id, user.name, projectId, categoryId);
            }
            setState(buildState(updated, namesRef.current));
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
            setState(buildState(updated, namesRef.current));
        } catch (err) {
            console.error('Failed to pause timer:', err);
        }
    }, [user, buildState]);

    const resume = useCallback(async () => {
        if (!user) return;
        try {
            const updated = await timerService.resumeTimer(user.id);
            setState(buildState(updated, namesRef.current));
        } catch (err) {
            console.error('Failed to resume timer:', err);
        }
    }, [user, buildState]);

    const stop = useCallback(async (notes?: string): Promise<TimeEntry | null> => {
        if (!user) return null;
        try {
            const entry = await timerService.stopTimer(user.id, notes);
            setState(IDLE_STATE);
            return entry && !entry.discarded ? entry : null;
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
