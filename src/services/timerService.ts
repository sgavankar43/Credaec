import { apiClient } from './apiClient';
import type { ActiveTimer, TimeLog, WorkCategory, WorkType } from '../types/schema';

export type { ActiveTimer, TimeLog };

export const timerService = {
    async getActiveTimer(userId: string): Promise<ActiveTimer | null> {
        return apiClient.get<ActiveTimer | null>(`/timers/active/${encodeURIComponent(userId)}`);
    },

    async getAllActiveTimers(): Promise<ActiveTimer[]> {
        return apiClient.get<ActiveTimer[]>('/timers/active');
    },

    async startTimer(params: {
        projectId?: string | null;
        workType?: WorkType;
        workCategory?: WorkCategory;
        isBillable?: boolean;
        changeRequestId?: string | null;
        taskCategoryId?: string | null;
        notes?: string;
    }): Promise<ActiveTimer> {
        const isBillable = params.workCategory
            ? params.workCategory === 'BILLABLE'
            : (params.isBillable ?? true);
        const normalizedProjectId = !params.projectId || params.projectId === 'OTHER' ? null : params.projectId;
        const normalizedTaskCategoryId = !params.taskCategoryId || params.taskCategoryId === 'OTHER' ? null : params.taskCategoryId;
        return apiClient.post<ActiveTimer>('/timers/start', {
            projectId: normalizedProjectId,
            workType: params.workType || (normalizedProjectId ? 'BASELINE' : 'OTHER'),
            workCategory: isBillable ? 'BILLABLE' : 'NON_BILLABLE',
            isBillable,
            changeRequestId: params.changeRequestId || null,
            taskCategoryId: normalizedTaskCategoryId,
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
