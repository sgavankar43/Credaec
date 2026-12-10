import { apiClient } from './apiClient';
import type { ActiveTimer, TimeLog, WorkType } from '../types/schema';

export type { ActiveTimer, TimeLog };

export const timerService = {
    async getActiveTimer(userId: string): Promise<ActiveTimer | null> {
        return apiClient.get<ActiveTimer | null>(`/timers/active/${encodeURIComponent(userId)}`);
    },

    async getAllActiveTimers(): Promise<ActiveTimer[]> {
        return apiClient.get<ActiveTimer[]>('/timers/active');
    },

    async startTimer(params: {
        projectId: string;
        workType?: WorkType;
        changeRequestId?: string | null;
        notes?: string;
    }): Promise<ActiveTimer> {
        return apiClient.post<ActiveTimer>('/timers/start', {
            projectId: params.projectId,
            workType: params.workType || 'BASELINE',
            changeRequestId: params.changeRequestId || null,
            notes: params.notes || '',
        });
    },

    async pauseTimer(userId?: string): Promise<ActiveTimer> {
        return apiClient.post<ActiveTimer>('/timers/pause', userId ? { userId } : {});
    },

    async resumeTimer(userId?: string): Promise<ActiveTimer> {
        return apiClient.post<ActiveTimer>('/timers/resume', userId ? { userId } : {});
    },

    async stopTimer(userId?: string, notes?: string): Promise<TimeLog> {
        return apiClient.post<TimeLog>('/timers/stop', { userId, notes });
    },
};
