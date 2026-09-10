import { apiClient, setTokens, clearTokens } from './apiClient';
import type { AuthUser } from '../context/AuthContext';

interface LoginResponse {
    accessToken: string;
    refreshToken: string;
    user: AuthUser;
}

interface MeResponse extends AuthUser {
    emailPrefs?: {
        taskAssign: boolean;
        taskUpdate: boolean;
        approval: boolean;
    };
}

export const authService = {
    async login(email: string, password: string): Promise<AuthUser> {
        const data = await apiClient.post<LoginResponse>('/auth/login', { email, password });
        setTokens(data.accessToken, data.refreshToken);
        return data.user;
    },

    async getMe(): Promise<MeResponse> {
        return apiClient.get<MeResponse>('/auth/me');
    },

    async changePassword(currentPassword: string, newPassword: string): Promise<void> {
        await apiClient.post('/auth/change-password', { currentPassword, newPassword });
    },

    async forgotPassword(email: string): Promise<void> {
        await apiClient.post('/auth/forgot-password', { email });
    },

    async resetPassword(token: string, newPassword: string): Promise<void> {
        await apiClient.post('/auth/reset-password', { token, newPassword });
    },

    async logout(): Promise<void> {
        const refreshToken = localStorage.getItem('credence_refresh_token');
        try {
            await apiClient.post('/auth/logout', { refreshToken });
        } catch {
            // ignore errors on logout
        }
        clearTokens();
    },
};

export interface Notification {
    id: string;
    userId: string;
    title: string;
    message: string;
    type: string | null;
    isRead: boolean;
    emailSent: boolean;
    createdAt: string;
}

export const notificationService = {
    async getAll(): Promise<Notification[]> {
        return apiClient.get<Notification[]>('/notifications');
    },

    async markRead(id: string): Promise<void> {
        await apiClient.put(`/notifications/${id}/read`);
    },

    async markAllRead(): Promise<void> {
        await apiClient.put('/notifications/read-all');
    },

    async create(userId: string, title: string, message: string, type?: string): Promise<Notification> {
        return apiClient.post<Notification>('/notifications', { userId, title, message, type });
    },
};

export interface ApiUser {
    id: string;
    name: string;
    email: string;
    role: 'ADMIN' | 'EMPLOYEE';
    department: string | null;
    designation: string | null;
    avatarInitials: string;
    status: string;
    hourlyCostRate: number | null;
}

export const userService = {
    async getAll(): Promise<ApiUser[]> {
        return apiClient.get<ApiUser[]>('/users');
    },

    async create(user: { name: string; email: string; role: string; department?: string; designation?: string; password: string; hourlyCostRate?: number }): Promise<ApiUser> {
        return apiClient.post<ApiUser>('/users', user);
    },

    async update(id: string, updates: Partial<ApiUser>): Promise<ApiUser> {
        return apiClient.put<ApiUser>(`/users/${encodeURIComponent(id)}`, updates);
    },

    async resetPassword(id: string, newPassword: string): Promise<void> {
        await apiClient.put(`/users/${encodeURIComponent(id)}/password`, { newPassword });
    },

    async deleteUser(id: string): Promise<void> {
        await apiClient.delete(`/users/${encodeURIComponent(id)}`);
    },
};
