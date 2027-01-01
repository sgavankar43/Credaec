export type Role = 'ADMIN' | 'EMPLOYEE';
export type ClientStatus = 'ACTIVE' | 'INACTIVE';
export type ProjectStatus = 'PLANNING' | 'ACTIVE' | 'ON_HOLD' | 'COMPLETED' | 'CANCELLED';
export type PayoutStatus = 'PENDING' | 'APPROVED' | 'PAID';
export type PayoutType = 'PROJECT_BASE_PAY' | 'LAST_MINUTE_CHANGE_PAY';
export type PayModel = 'FLAT' | 'HOURLY';
export type WorkType = 'BASELINE' | 'CHANGE_REQUEST' | 'OTHER';
export type WorkCategory = 'BILLABLE' | 'NON_BILLABLE';
export type TimeLogStatus = 'DRAFT' | 'SUBMITTED' | 'APPROVED' | 'REJECTED' | 'LOCKED';
export type VerificationMode = 'AUTO_VERIFIED' | 'REQUIRES_APPROVAL';
export type ApprovalStatus = 'SUBMITTED' | 'PENDING' | 'APPROVED' | 'REJECTED' | 'OVERDUE';
export type ChangeRequestStatus = ProjectStatus;
export type InvolvementType = 'CORE_ONLY' | 'CORE_AND_VARIABLE' | 'VARIABLE_ONLY';

export interface User {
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
}

export interface Client {
    id: string;
    clientName: string;
    companyName: string;
    country: string;
    defaultCurrency: string;
    email: string;
    phone: string;
    status: ClientStatus;
    projectsCount?: number;
    activeProjectsCount?: number;
    totalRevenueBase?: number;
    totalPayouts?: number;
    netProfit?: number;
    marginPercent?: number;
    createdAt?: string;
}

export interface ClientProjectsResponse {
    client: Client;
    summary: {
        projectsCount: number;
        activeProjectsCount?: number;
        baseRevenueLocked?: number;
        crRevenueBase?: number;
        totalRevenueBase: number;
        basePayouts?: number;
        crPayouts?: number;
        totalPayouts: number;
        netProfit: number;
        marginPercent: number;
        hoursLogged?: number;
    };
    projects: Project[];
}

export interface Project {
    id: string;
    clientId: string;
    clientName: string;
    clientCompanyName?: string;
    clientCountry?: string;
    projectCode: string;
    title: string;
    status: ProjectStatus;
    startDate: string;
    endDate: string;
    currencyCode: string;
    estimatedHours: number;
    hourlyClientRate: number;
    manualProjectCost: number;
    manualExchangeRate: number;
    baseRevenueLocked: number;
    description: string;
    coreTeamCount?: number;
    crCount?: number;
    crRevenueBase?: number;
    totalRevenueBase?: number;
    totalPayouts?: number;
    netProfit?: number;
    marginPercent?: number;
    hoursLogged?: number;
    createdAt?: string;
}

export interface ProjectAssignment {
    id: string;
    projectId: string;
    employeeId: string;
    assignedRole: string;
    allocatedHours: number;
    fixedPayAmount: number;
    payoutStatus: PayoutStatus;
    assignedAt?: string;
}

export interface ChangeRequestAssignment {
    id: string;
    assignmentId?: string;
    changeRequestId: string;
    changeTitle?: string;
    employeeId: string;
    employeeCode?: string;
    fullName: string;
    employeeName?: string;
    payModel: PayModel;
    hoursWorked: number;
    rateOrFlatFee: number;
    extraPayAmount: number;
    payoutStatus: PayoutStatus;
}

export interface ChangeRequest {
    id: string;
    projectId: string;
    title: string;
    description: string;
    isBillable: boolean;
    clientExtraFee: number;
    extraRevenueBase: number;
    status: ChangeRequestStatus;
    requestedAt: string;
    assigneeCount?: number;
    totalVariablePayout?: number;
    assignments: ChangeRequestAssignment[];
}

export interface UnifiedChangeBreakdown {
    assignmentId: string;
    changeRequestId: string;
    changeTitle: string;
    payModel: PayModel;
    hoursWorked: number;
    rateOrFlatFee: number;
    extraPayAmount: number;
    payoutStatus: PayoutStatus;
}

export interface UnifiedContributor {
    employeeId: string;
    employeeCode: string;
    fullName: string;
    designation: string;
    assignmentId: string | null;
    assignedRole: string;
    allocatedHours: number;
    basePayoutStatus: PayoutStatus | null;
    involvement: InvolvementType;
    baseHours: number;
    changeRequestHours: number;
    projectBasePay: number;
    lastMinuteChangePay: number;
    totalPaid: number;
    changeBreakdown: UnifiedChangeBreakdown[];
}

export interface ProjectTeamPayoutsResponse {
    projectId: string;
    projectCode: string;
    title: string;
    status: ProjectStatus;
    startDate: string;
    endDate: string;
    estimatedHours: number;
    hourlyClientRate: number;
    manualProjectCost: number;
    description: string;
    client: {
        id: string;
        clientName: string;
        companyName: string;
        country: string;
        defaultCurrency: string;
    };
    financialSummary: {
        currencyCode: string;
        manualExchangeRate: number;
        baseRevenueLocked: number;
        totalCrRevenue: number;
        totalProjectRevenue: number;
        totalTeamPayout: number;
        netProfit: number;
        marginPercent: number;
    };
    contributors: UnifiedContributor[];
}

export interface TaskCategory {
    id: string;
    name: string;
    workCategory: WorkCategory;
    isBillable: boolean;
    isNotesRequired: boolean;
    defaultRate: number | null;
    status: 'ACTIVE' | 'INACTIVE';
    usageCount?: number;
    createdAt?: string;
    updatedAt?: string;
}

export interface TimeLog {
    id: string;
    projectId: string | null;
    projectCode?: string;
    projectTitle?: string;
    clientId?: string | null;
    clientName?: string | null;
    employeeId: string;
    employeeCode?: string;
    employeeName?: string;
    changeRequestId: string | null;
    changeRequestTitle?: string | null;
    changeTitle?: string | null;
    taskCategoryId?: string | null;
    taskCategoryName?: string | null;
    workType: WorkType;
    workCategory: WorkCategory;
    isBillable: boolean;
    hoursLogged: number;
    durationMs: number;
    loggedDate: string;
    startTime?: string | null;
    endTime?: string | null;
    notes: string;
    source: 'TIMER' | 'MANUAL';
    verificationMode: VerificationMode;
    status: TimeLogStatus;
    submittedAt?: string | null;
    approvedBy?: string | null;
    approvedByName?: string | null;
    approvedAt?: string | null;
    rejectedReason?: string | null;
    lockedAt?: string | null;
    createdAt?: string;
    updatedAt?: string;
}

export interface ApprovalEntry {
    id: string;
    date: string;
    projectId: string | null;
    projectCode?: string;
    projectName: string;
    clientName?: string;
    changeRequestId?: string | null;
    changeRequestTitle?: string | null;
    taskCategoryId?: string | null;
    taskCategoryName?: string | null;
    workType: WorkType;
    workCategory: WorkCategory;
    isBillable: boolean;
    source: 'MANUAL';
    verificationMode?: VerificationMode;
    hoursLogged: number;
    durationMs: number;
    durationSeconds: number;
    status: TimeLogStatus;
    notes: string;
    startTime?: string | null;
    endTime?: string | null;
    submittedAt?: string | null;
    approvedBy?: string | null;
    approvedByName?: string | null;
    approvedAt?: string | null;
    rejectedReason?: string | null;
}

export interface ApprovalRequest {
    id: string;
    employeeId: string;
    employeeCode?: string;
    employeeName: string;
    department?: string;
    designation?: string;
    avatarInitials: string;
    weekStartDate: string;
    weekEndDate: string;
    weekRange: string;
    submittedOn: string;
    submittedAt: string;
    status: ApprovalStatus;
    totalSeconds: number;
    billableSeconds: number;
    nonBillableSeconds: number;
    totalHours: number;
    billableHours: number;
    nonBillableHours: number;
    manualEntriesCount: number;
    pendingManualCount: number;
    projectCount: number;
    projects: string[];
    projectIds: string[];
    approvedBy?: string;
    approvedAt?: string;
    lastUpdated: string;
    costRate: number;
    totalCost: number;
    billableValue: number;
    entries: ApprovalEntry[];
}

export interface ActiveTimer {
    id: string;
    userId: string;
    userName: string;
    projectId: string | null;
    projectCode?: string;
    projectTitle?: string;
    clientName?: string;
    workType: WorkType;
    workCategory?: WorkCategory;
    isBillable?: boolean;
    changeRequestId: string | null;
    changeRequestTitle?: string | null;
    changeTitle?: string | null;
    taskCategoryId?: string | null;
    taskCategoryName?: string | null;
    firstStartedAt?: string | null;
    startTime: string | null;
    accumulatedMs?: number;
    accumulatedSeconds: number;
    status: 'RUNNING' | 'PAUSED';
    date: string;
    notes?: string;
    elapsedMs?: number;
    elapsedSeconds: number;
    durationMinutes: number;
    serverTime?: string;
    finalizedEntry?: TimeLog | null;
}

export interface EmployeeProjectSummary {
    id: string;
    projectCode: string;
    title: string;
    clientId: string;
    clientName: string;
    status: ProjectStatus;
    startDate: string;
    endDate: string;
    description: string;
    involvement: InvolvementType;
    assignedRole: string;
    allocatedHours: number;
    projectBasePay: number;
    basePayoutStatus: PayoutStatus | null;
    lastMinuteChangePay: number;
    totalCompensation: number;
    baseHoursLogged: number;
    crHoursLogged: number;
    crAssignedCount: number;
}

export interface EmployeeProjectWorkspace {
    project: {
        id: string;
        projectCode: string;
        title: string;
        clientName: string;
        clientCompanyName: string;
        status: ProjectStatus;
        startDate: string;
        endDate: string;
        description: string;
    };
    involvement: InvolvementType;
    coreAssignment: {
        id: string;
        assignedRole: string;
        allocatedHours: number;
        fixedPayAmount: number;
        payoutStatus: PayoutStatus;
    } | null;
    crAssignments: Array<{
        id: string;
        changeRequestId: string;
        title: string;
        description: string;
        status: ChangeRequestStatus;
        payModel: PayModel;
        hoursWorked: number;
        rateOrFlatFee: number;
        extraPayAmount: number;
        payoutStatus: PayoutStatus;
    }>;
    compensation: {
        projectBasePay: number;
        lastMinuteChangePay: number;
        totalCompensation: number;
    };
    hours: {
        allocatedBaseHours: number;
        baseHoursLogged: number;
        crHoursLogged: number;
        totalHoursLogged: number;
    };
    timeLogs: TimeLog[];
}

export interface ClientAuditRow {
    clientId: string;
    clientName: string;
    companyName: string;
    country: string;
    projectsDelivered: number;
    totalRevenueBase: number;
    basePayouts: number;
    crPayouts: number;
    totalPayoutCost: number;
    netProfit: number;
    profitMarginPercent: number;
    totalChangeRequests: number;
    unbilledChangeRequests: number;
    unbilledChangeRatioPercent: number;
}

export interface EmployeeAuditRow {
    employeeId: string;
    employeeCode: string;
    fullName: string;
    department: string;
    designation: string;
    projectsHandled: number;
    allocatedBaseHours: number;
    actualBaseHours: number;
    changeRequestHours: number;
    totalHoursWorked: number;
    basePayEarned: number;
    changeRequestPayEarned: number;
    totalEarned: number;
    effectiveHourlyCost: number;
    estimationAccuracyRatio: number | null;
    changeRequestsHandled: number;
}

export interface SixMonthAuditReport {
    auditWindow: {
        startDate: string;
        endDate: string;
    };
    summary: {
        totalRevenueBase: number;
        totalPayoutCost: number;
        netProfit: number;
        overallMarginPercent: number;
        totalChangeRequests: number;
        unbilledChangeRequests: number;
        totalHoursLogged: number;
    };
    clientReport: ClientAuditRow[];
    employeeReport: EmployeeAuditRow[];
}

export interface PayoutLedgerEntry {
    id: string;
    employeeId: string;
    employeeCode: string;
    employeeName: string;
    projectId: string;
    projectCode: string;
    projectTitle: string;
    assignmentId: string | null;
    crAssignmentId: string | null;
    payoutType: PayoutType;
    amountBase: number;
    status: PayoutStatus;
    approvedAt: string | null;
    paidAt: string | null;
    createdAt: string;
}

export interface Notification {
    id: string;
    userId: string;
    title: string;
    message: string;
    type: 'INFO' | 'WARNING' | 'SUCCESS';
    isRead: boolean;
    emailSent?: boolean;
    createdAt: string;
    link?: string;
}

export type CalendarEventType = 'MEETING' | 'DEADLINE' | 'MILESTONE' | 'HOLIDAY' | 'COMPANY' | 'OTHER';

export interface CalendarEvent {
    id: string;
    title: string;
    description: string;
    eventDate: string;
    startTime: string | null;
    endTime: string | null;
    isAllDay: boolean;
    eventType: CalendarEventType;
    location: string;
    projectId: string | null;
    projectCode: string | null;
    projectTitle: string | null;
    createdBy: string | null;
    createdByName: string | null;
    createdAt?: string | null;
    updatedAt?: string | null;
}
