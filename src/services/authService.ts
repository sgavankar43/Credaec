import { apiClient, setTokens, logoutSession } from './apiClient';
import type {
    EmployeeProjectSummary,
    Notification,
    PayoutLedgerEntry,
    Role,
} from '../types/schema';

export interface LoginResponse {
    accessToken: string;
    refreshToken: string;
    user: {
        id: string;
        employeeCode?: string;
        name: string;
        email: string;
        role: Role;
        avatarInitials: string;
        designation?: string;
        department?: string;
    };
}

export interface UserProfile {
    id: string;
    employeeCode: string;
    name: string;
    email: string;
    role: Role;
    avatarInitials: string;
    designation?: string;
    department?: string;
    status: 'ACTIVE' | 'INACTIVE';
    createdAt?: string;
    emailPrefs?: {
        taskAssign: boolean;
        taskUpdate: boolean;
        approval: boolean;
    };
}

export interface DirectoryUser {
    id: string;
    employeeCode: string;
    name: string;
    avatarInitials: string;
    designation?: string;
    department?: string;
    role: Role;
}

export interface BulkEmployeeRow {
    employeeCode?: string;
    name: string;
    email: string;
    department?: string;
    designation?: string;
    role?: string;
    password?: string;
}

export interface UserWorkSummary {
    user: UserProfile;
    projects: EmployeeProjectSummary[];
    ledger: PayoutLedgerEntry[];
}

export interface BulkUploadResult {
    createdCount?: number;
    skippedCount?: number;
    created: UserProfile[];
    skipped?: Array<{ row: number; email?: string; reason: string }>;
    errors: Array<{ row: number; email?: string; reason: string }>;
    emailsSent: number;
    emailConfigured?: boolean;
    summary: {
        totalRows: number;
        createdCount: number;
        skippedCount: number;
        errorCount: number;
    };
}

export const authService = {
    async login(email: string, password: string): Promise<LoginResponse['user']> {
        const res = await apiClient.post<LoginResponse>('/auth/login', { email, password });
        setTokens(res.accessToken, res.refreshToken);
        return res.user;
    },

    async logout(): Promise<void> {
        await logoutSession();
    },

    async getMe(): Promise<UserProfile> {
        return apiClient.get<UserProfile>('/auth/me');
    },

    async updateProfile(data: { name?: string; designation?: string; department?: string; emailPrefs?: Record<string, boolean> }): Promise<UserProfile> {
        return apiClient.put<UserProfile>('/auth/profile', data);
    },

    async changePassword(currentPassword: string, newPassword: string): Promise<{ message: string }> {
        return apiClient.post('/auth/change-password', { currentPassword, newPassword });
    },

    async forgotPassword(email: string): Promise<{ message: string; resetToken?: string; resetUrl?: string }> {
        return apiClient.post('/auth/forgot-password', { email });
    },

    async resetPassword(token: string, newPassword: string): Promise<{ message: string }> {
        return apiClient.post('/auth/reset-password', { token, newPassword });
    },

    async getDirectory(): Promise<DirectoryUser[]> {
        return apiClient.get<DirectoryUser[]>('/users/directory');
    },

    async getUsers(params?: { role?: string; active?: string; q?: string }): Promise<UserProfile[]> {
        const search = new URLSearchParams();
        if (params?.role) search.set('role', params.role);
        if (params?.active !== undefined) search.set('active', params.active);
        if (params?.q) search.set('q', params.q);
        const qs = search.toString();
        return apiClient.get<UserProfile[]>(`/users${qs ? `?${qs}` : ''}`);
    },

    async createUser(data: {
        employeeCode?: string;
        name: string;
        email: string;
        password: string;
        role?: Role;
        designation?: string;
        department?: string;
    }): Promise<UserProfile> {
        return apiClient.post<UserProfile>('/users', data);
    },

    async bulkCreateUsers(employees: BulkEmployeeRow[]): Promise<BulkUploadResult> {
        return apiClient.post<BulkUploadResult>('/users/bulk', { employees });
    },

    async updateUser(id: string, data: Partial<UserProfile>): Promise<UserProfile> {
        return apiClient.put<UserProfile>(`/users/${encodeURIComponent(id)}`, data);
    },

    async resetUserPassword(id: string, newPassword: string): Promise<{ message: string }> {
        return apiClient.put(`/users/${encodeURIComponent(id)}/password`, { newPassword });
    },

    async getUserWorkSummary(id: string): Promise<UserWorkSummary> {
        return apiClient.get<UserWorkSummary>(`/users/${encodeURIComponent(id)}/work-summary`);
    },

    async deleteUser(id: string): Promise<{ message: string }> {
        return apiClient.delete(`/users/${encodeURIComponent(id)}`);
    },
};

export const notificationService = {
    async getAll(): Promise<Notification[]> {
        return apiClient.get<Notification[]>('/notifications');
    },

    async markRead(id: string): Promise<{ message: string }> {
        return apiClient.put(`/notifications/${encodeURIComponent(id)}/read`, {});
    },

    async markAllRead(): Promise<{ message: string }> {
        return apiClient.put('/notifications/read-all', {});
    },
};
