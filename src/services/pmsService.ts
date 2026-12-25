import { apiClient } from './apiClient';
import type {
    ChangeRequest,
    ChangeRequestAssignment,
    ChangeRequestStatus,
    Client,
    ClientProjectsResponse,
    ClientStatus,
    EmployeeProjectSummary,
    EmployeeProjectWorkspace,
    PayModel,
    PayoutLedgerEntry,
    PayoutStatus,
    Project,
    ProjectAssignment,
    ProjectStatus,
    ProjectTeamPayoutsResponse,
    SixMonthAuditReport,
    TaskCategory,
    TimeLog,
    TimeLogStatus,
    WorkCategory,
    WorkType,
    ApprovalRequest,
} from '../types/schema';

export const pmsService = {
    // ── Clients ──
    async listClients(q?: string): Promise<Client[]> {
        const qs = q ? `?q=${encodeURIComponent(q)}` : '';
        return apiClient.get<Client[]>(`/clients${qs}`);
    },

    async getClient(clientId: string): Promise<Client> {
        return apiClient.get<Client>(`/clients/${encodeURIComponent(clientId)}`);
    },

    async getClientProjects(clientId: string): Promise<ClientProjectsResponse> {
        return apiClient.get<ClientProjectsResponse>(`/clients/${encodeURIComponent(clientId)}/projects`);
    },

    async createClient(payload: {
        clientName: string;
        companyName?: string;
        country?: string;
        defaultCurrency?: string;
        email?: string;
        phone?: string;
        status?: ClientStatus;
    }): Promise<Client> {
        return apiClient.post<Client>('/clients', payload);
    },

    async updateClient(
        clientId: string,
        payload: Partial<{
            clientName: string;
            companyName: string;
            country: string;
            defaultCurrency: string;
            email: string;
            phone: string;
            status: ClientStatus;
        }>,
    ): Promise<Client> {
        return apiClient.put<Client>(`/clients/${encodeURIComponent(clientId)}`, payload);
    },

    async deleteClient(clientId: string): Promise<{ success: boolean }> {
        return apiClient.delete(`/clients/${encodeURIComponent(clientId)}`);
    },

    // ── Projects ──
    async listAdminProjects(): Promise<Project[]> {
        return apiClient.get<Project[]>('/projects');
    },

    async listEmployeeProjects(): Promise<EmployeeProjectSummary[]> {
        return apiClient.get<EmployeeProjectSummary[]>('/projects?scope=employee');
    },

    async getProject(projectId: string): Promise<Project> {
        return apiClient.get<Project>(`/projects/${encodeURIComponent(projectId)}`);
    },

    async getEmployeeProjectWorkspace(projectId: string): Promise<EmployeeProjectWorkspace> {
        return apiClient.get<EmployeeProjectWorkspace>(
            `/projects/${encodeURIComponent(projectId)}?scope=employee`,
        );
    },

    async createProject(payload: {
        clientId: string;
        projectCode: string;
        title: string;
        status?: ProjectStatus;
        startDate: string;
        endDate?: string;
        currencyCode: string;
        estimatedHours: number;
        hourlyClientRate?: number;
        manualProjectCost: number;
        manualExchangeRate: number;
        description?: string;
        assignments?: Array<{
            employeeId: string;
            assignedRole: string;
            allocatedHours: number;
            fixedPayAmount: number;
        }>;
    }): Promise<Project> {
        return apiClient.post<Project>('/projects', payload);
    },

    async updateProject(
        projectId: string,
        payload: Partial<{
            clientId: string;
            projectCode: string;
            title: string;
            status: ProjectStatus;
            startDate: string;
            endDate: string;
            estimatedHours: number;
            hourlyClientRate: number;
            description: string;
        }>,
    ): Promise<Project> {
        return apiClient.put<Project>(`/projects/${encodeURIComponent(projectId)}`, payload);
    },

    async deleteProject(projectId: string): Promise<{ success: boolean }> {
        return apiClient.delete(`/projects/${encodeURIComponent(projectId)}`);
    },

    // ── Core Team Assignments & Base Pay ──
    async addProjectAssignment(
        projectId: string,
        payload: {
            employeeId: string;
            assignedRole: string;
            allocatedHours: number;
            fixedPayAmount: number;
        },
    ): Promise<ProjectAssignment> {
        return apiClient.post<ProjectAssignment>(`/projects/${encodeURIComponent(projectId)}/assignments`, payload);
    },

    async updateProjectAssignment(
        projectId: string,
        assignmentId: string,
        payload: Partial<{
            assignedRole: string;
            allocatedHours: number;
            fixedPayAmount: number;
            payoutStatus: PayoutStatus;
        }>,
    ): Promise<ProjectAssignment> {
        return apiClient.patch<ProjectAssignment>(
            `/projects/${encodeURIComponent(projectId)}/assignments/${encodeURIComponent(assignmentId)}`,
            payload,
        );
    },

    async removeProjectAssignment(projectId: string, assignmentId: string): Promise<{ success: boolean }> {
        return apiClient.delete(
            `/projects/${encodeURIComponent(projectId)}/assignments/${encodeURIComponent(assignmentId)}`,
        );
    },

    // ── Change Requests & Selective Staffing ──
    async listChangeRequests(projectId: string): Promise<ChangeRequest[]> {
        return apiClient.get<ChangeRequest[]>(`/projects/${encodeURIComponent(projectId)}/change-requests`);
    },

    async createChangeRequest(
        projectId: string,
        payload: {
            title: string;
            description?: string;
            isBillable: boolean;
            clientExtraFee: number;
            status?: ChangeRequestStatus;
        },
    ): Promise<ChangeRequest> {
        return apiClient.post<ChangeRequest>(`/projects/${encodeURIComponent(projectId)}/change-requests`, payload);
    },

    async updateChangeRequest(
        crId: string,
        payload: Partial<{
            title: string;
            description: string;
            isBillable: boolean;
            clientExtraFee: number;
            status: ChangeRequestStatus;
        }>,
    ): Promise<ChangeRequest> {
        return apiClient.patch<ChangeRequest>(`/change-requests/${encodeURIComponent(crId)}`, payload);
    },

    async assignEmployeeToChangeRequest(
        crId: string,
        payload: {
            employeeId: string;
            payModel: PayModel;
            hoursWorked: number;
            rateOrFlatFee: number;
        },
    ): Promise<ChangeRequestAssignment> {
        return apiClient.post<ChangeRequestAssignment>(
            `/change-requests/${encodeURIComponent(crId)}/assignments`,
            payload,
        );
    },

    async updateChangeRequestAssignment(
        crId: string,
        assignmentId: string,
        payload: Partial<{
            payModel: PayModel;
            hoursWorked: number;
            rateOrFlatFee: number;
            payoutStatus: PayoutStatus;
        }>,
    ): Promise<ChangeRequestAssignment> {
        return apiClient.patch<ChangeRequestAssignment>(
            `/change-requests/${encodeURIComponent(crId)}/assignments/${encodeURIComponent(assignmentId)}`,
            payload,
        );
    },

    // ── Unified Contributors & Payout Roster ──
    async getProjectTeamPayouts(projectId: string): Promise<ProjectTeamPayoutsResponse> {
        return apiClient.get<ProjectTeamPayoutsResponse>(`/projects/${encodeURIComponent(projectId)}/team-payouts`);
    },

    // ── Task Categories ──
    async listTaskCategories(params?: {
        includeInactive?: boolean;
        workCategory?: WorkCategory;
    }): Promise<TaskCategory[]> {
        const search = new URLSearchParams();
        if (params?.includeInactive) search.set('includeInactive', 'true');
        if (params?.workCategory) search.set('workCategory', params.workCategory);
        const qs = search.toString();
        return apiClient.get<TaskCategory[]>(`/categories${qs ? `?${qs}` : ''}`);
    },

    async createTaskCategory(payload: {
        name: string;
        workCategory: WorkCategory;
        isBillable: boolean;
        isNotesRequired: boolean;
        defaultRate?: number | null;
        status?: 'ACTIVE' | 'INACTIVE';
    }): Promise<TaskCategory> {
        return apiClient.post<TaskCategory>('/categories', payload);
    },

    async updateTaskCategory(
        id: string,
        payload: Partial<{
            name: string;
            workCategory: WorkCategory;
            isBillable: boolean;
            isNotesRequired: boolean;
            defaultRate: number | null;
            status: 'ACTIVE' | 'INACTIVE';
        }>,
    ): Promise<TaskCategory> {
        return apiClient.put<TaskCategory>(`/categories/${encodeURIComponent(id)}`, payload);
    },

    async deleteTaskCategory(id: string): Promise<{ success: boolean }> {
        return apiClient.delete(`/categories/${encodeURIComponent(id)}`);
    },

    // ── Time Logs ──
    async listTimeLogs(params?: {
        projectId?: string;
        clientId?: string;
        employeeId?: string;
        taskCategoryId?: string;
        workType?: WorkType;
        workCategory?: WorkCategory;
        isBillable?: boolean;
        status?: TimeLogStatus;
        source?: 'MANUAL' | 'TIMER';
        startDate?: string;
        endDate?: string;
    }): Promise<TimeLog[]> {
        const search = new URLSearchParams();
        if (params?.projectId) search.set('projectId', params.projectId);
        if (params?.clientId) search.set('clientId', params.clientId);
        if (params?.employeeId) search.set('employeeId', params.employeeId);
        if (params?.taskCategoryId) search.set('taskCategoryId', params.taskCategoryId);
        if (params?.workType) search.set('workType', params.workType);
        if (params?.workCategory) search.set('workCategory', params.workCategory);
        if (params?.isBillable !== undefined) search.set('isBillable', String(params.isBillable));
        if (params?.status) search.set('status', params.status);
        if (params?.source) search.set('source', params.source);
        if (params?.startDate) search.set('startDate', params.startDate);
        if (params?.endDate) search.set('endDate', params.endDate);
        const qs = search.toString();
        return apiClient.get<TimeLog[]>(`/time-logs${qs ? `?${qs}` : ''}`);
    },

    async createTimeLog(payload: {
        projectId?: string | null;
        employeeId?: string;
        changeRequestId?: string | null;
        taskCategoryId?: string | null;
        workType: WorkType;
        workCategory?: WorkCategory;
        isBillable?: boolean;
        hoursLogged: number;
        durationMs?: number;
        loggedDate?: string;
        startTime?: string | null;
        endTime?: string | null;
        notes?: string;
        source?: 'MANUAL' | 'TIMER';
        status?: TimeLogStatus;
    }): Promise<TimeLog> {
        return apiClient.post<TimeLog>('/time-logs', payload);
    },

    async updateTimeLog(
        id: string,
        payload: Partial<{
            workCategory: WorkCategory;
            isBillable: boolean;
            hoursLogged: number;
            durationMs: number;
            notes: string;
            status: TimeLogStatus;
            rejectedReason: string | null;
        }>,
    ): Promise<TimeLog> {
        return apiClient.put<TimeLog>(`/time-logs/${encodeURIComponent(id)}`, payload);
    },

    async bulkUpdateTimeLogStatus(
        ids: string[],
        status: 'APPROVED' | 'REJECTED' | 'LOCKED',
        rejectedReason?: string,
    ): Promise<{ updated: number }> {
        return apiClient.post<{ updated: number }>('/time-logs/bulk-status', {
            ids,
            status,
            rejectedReason,
        });
    },

    async lockTimeLogs(dateFrom: string, dateTo: string): Promise<{ locked: number; skipped: number }> {
        return apiClient.post<{ locked: number; skipped: number }>('/time-logs/lock', {
            dateFrom,
            dateTo,
        });
    },

    async deleteTimeLog(id: string): Promise<{ success: boolean }> {
        return apiClient.delete(`/time-logs/${encodeURIComponent(id)}`);
    },

    // ── Timesheet Approvals (manual entries only) ──
    async listApprovals(): Promise<ApprovalRequest[]> {
        return apiClient.get<ApprovalRequest[]>('/approvals');
    },

    async updateApprovalStatus(
        id: string,
        payload: {
            status: 'APPROVED' | 'REJECTED';
            rejectedReason?: string;
            entryIds?: string[];
        },
    ): Promise<ApprovalRequest> {
        return apiClient.put<ApprovalRequest>(`/approvals/${encodeURIComponent(id)}`, payload);
    },

    async sendApprovalReminders(): Promise<{ notified: number; employees: number }> {
        return apiClient.post<{ notified: number; employees: number }>('/approvals/remind', {});
    },

    // ── 6-Month Audits & Payout Ledger ──
    async getSixMonthAudit(startDate?: string, endDate?: string): Promise<SixMonthAuditReport> {
        const search = new URLSearchParams();
        if (startDate) search.set('startDate', startDate);
        if (endDate) search.set('endDate', endDate);
        const qs = search.toString();
        return apiClient.get<SixMonthAuditReport>(`/audits/six-month${qs ? `?${qs}` : ''}`);
    },

    async getPayoutLedger(params?: {
        projectId?: string;
        employeeId?: string;
        status?: PayoutStatus;
    }): Promise<PayoutLedgerEntry[]> {
        const search = new URLSearchParams();
        if (params?.projectId) search.set('projectId', params.projectId);
        if (params?.employeeId) search.set('employeeId', params.employeeId);
        if (params?.status) search.set('status', params.status);
        const qs = search.toString();
        return apiClient.get<PayoutLedgerEntry[]>(`/audits/payout-ledger${qs ? `?${qs}` : ''}`);
    },
};
