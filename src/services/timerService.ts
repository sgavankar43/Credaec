import { apiClient } from './apiClient';

export interface ActiveTimer {
    id: string;
    userId: string;
    userName: string;
    projectId: string;
    categoryId: string;
    firstStartedAt?: string | null;
    startTime: string | null;
    accumulatedMs?: number;
    accumulatedSeconds: number;
    status: 'RUNNING' | 'PAUSED';
    date: string;
    elapsedMs?: number;
    elapsedSeconds: number;
    durationMinutes: number;
    serverTime?: string;
    finalizedEntry?: TimeEntry | null;
}

export interface TimeEntry {
    id: string;
    userId: string;
    projectId: string;
    categoryId: string;
    date: string;
    startTime?: string;
    endTime?: string;
    durationMs?: number;
    durationSeconds?: number;
    durationMinutes: number;
    description: string;
    status: string;
    isBillable: boolean;
    discarded?: boolean;
}

export const timerService = {
    async getActiveTimer(userId: string): Promise<ActiveTimer | null> {
        return apiClient.get<ActiveTimer | null>(`/timers/active/${encodeURIComponent(userId)}`);
    },

    async getAllActiveTimers(): Promise<ActiveTimer[]> {
        return apiClient.get<ActiveTimer[]>('/timers/active');
    },

    async startTimer(userId: string, userName: string, projectId: string, categoryId: string): Promise<ActiveTimer> {
        return apiClient.post<ActiveTimer>('/timers/start', {
            userId,
            userName,
            projectId,
            categoryId,
        });
    },

    async pauseTimer(userId: string): Promise<ActiveTimer> {
        return apiClient.post<ActiveTimer>('/timers/pause', { userId });
    },

    async resumeTimer(userId: string): Promise<ActiveTimer> {
        return apiClient.post<ActiveTimer>('/timers/resume', { userId });
    },

    async stopTimer(userId: string, notes?: string): Promise<TimeEntry> {
        return apiClient.post<TimeEntry>('/timers/stop', { userId, notes });
    },
};
