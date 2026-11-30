// Core Entities

export type Role = 'SUPER_ADMIN' | 'ADMIN' | 'PROJECT_MANAGER' | 'TEAM_LEAD' | 'EMPLOYEE';

export type UserStatus = 'ACTIVE' | 'INACTIVE';

export interface User {
    id: string;
    name: string;
    email: string;
    phone?: string;
    role: Role;
    status: UserStatus;
    avatarUrl?: string; // For UI
    avatarInitials?: string;
    department?: string;
    designation?: string;
    joiningDate?: string;
    hourlyCostRate?: number; // Admin only, internal cost
}

export interface Client {
    id: string;
    name: string;
    companyName: string;
    email?: string;
    phone?: string;
    currency: 'USD' | 'INR'; // Default currency
    status: 'ACTIVE' | 'INACTIVE';
    totalProjects: number;
}

export type ProjectStatus = 'PLANNED' | 'ACTIVE' | 'ON_HOLD' | 'COMPLETED' | 'CANCELLED';
export type ProjectType = 'HOURLY' | 'FIXED' | 'RETAINER' | 'INTERNAL';
export type Priority = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
export type ProjectPhase = 'SCHEMATIC_DESIGN' | 'DESIGN_DEVELOPMENT' | 'CONSTRUCTION_DOCS' | 'BIDDING' | 'CONSTRUCTION_ADMIN' | 'POST_CONSTRUCTION';

export interface Project {
    id: string;
    code: string;
    name: string;
    clientId: string;
    clientName: string; // Denormalized for UI
    status: ProjectStatus;
    type: ProjectType;
    priority: Priority;
    phase?: ProjectPhase;

    description?: string;
    startDate: string;
    endDate?: string;
    deliveryDate?: string;

    // Budget & Financials (Admin Only)
    budgetAmount?: number;
    currency: 'USD' | 'INR' | 'EUR' | 'GBP';
    estimatedHours: number;
    monthlyHourCap?: number;
    usedHours?: number;
    billableHours?: number;
    managerName?: string;

    // Billing Config
    billingMode: 'HOURLY_RATE' | 'FIXED_FEE' | 'RETAINER';
    rateLogic: 'GLOBAL_PROJECT_RATE' | 'CATEGORY_BASED_RATE' | 'EMPLOYEE_BASED_RATE';
    globalRate?: number; // Used if rateLogic is GLOBAL

    // Milestones (Optional)
    milestones?: {
        id: string;
        name: string;
        estimatedHours?: number;
        budgetAmount?: number;
        deadline?: string;
        status: 'PENDING' | 'COMPLETED';
    }[];

    // Team Configuration
    teamMembers: {
        userId: string;
        role: 'PROJECT_MANAGER' | 'ENGINEER' | 'DRAFTER' | 'REVIEWER';
        accessLevel: {
            canLogTime: boolean;
            canEditEntries: boolean;
            canApproveTime: boolean;
        };
        costRate?: number; // Internal cost
        billableRate?: number; // Specific billable rate for this project
        maxHoursPerWeek?: number;
    }[];

    // Task & Entry Rules
    allowedCategoryIds?: string[]; // If empty, all allowed
    entryRules: {
        notesRequired: boolean;
        minTimeUnit: 5 | 10 | 15; // Minutes
        allowFutureEntry: boolean;
        allowBackdatedEntry: boolean;
    };

    // Notification Thresholds
    alerts: {
        budgetThresholdPct: number; // e.g., 80
        deadlineAlertDays: number; // e.g., 7
    };

    // Legacy metrics (kept for compatibility, though likely computed)
    usedBudget?: number;
    projectManagerId?: string; // Kept for quick lookup
}

export interface TaskCategory {
    id: string;
    name: string;
    isBillable: boolean;
    defaultRate?: number; // Optional override
    isNotesRequired: boolean;
    restrictedToProjects?: string[]; // IDs of projects this is allowed for. If empty, allowed for all.
}

export interface Task {
    id: string;
    projectId: string;
    title: string;
    categoryId: string;
    assignedToId?: string;
    status: 'NOT_STARTED' | 'IN_PROGRESS' | 'BLOCKED' | 'COMPLETED';
    priority: Priority;
    dueDate?: string;
}

export type TimeEntryStatus = 'DRAFT' | 'SUBMITTED' | 'APPROVED' | 'REJECTED' | 'LOCKED' | 'PAUSED' | 'RUNNING';

export interface TimeEntry {
    id: string;
    userId: string;
    projectId: string;
    taskId?: string; // Optional if logging against category directly
    categoryId: string; // Required

    date: string;
    startTime?: string;
    endTime?: string;
    durationMinutes: number;
    durationSeconds?: number;
    durationMs?: number;

    description?: string;
    isBillable: boolean;
    status: TimeEntryStatus;
    submittedAt?: string;
    approvedBy?: string;
    approvedAt?: string;
    lockedAt?: string;
}

export interface Timesheet {
    id: string;
    userId: string;
    weekStartDate: string;
    weekEndDate: string;
    totalMinutes: number;
    status: TimeEntryStatus;
    submittedAt?: string;
    approvedBy?: string;
}

export interface AvailabilityEvent {
    id: string;
    title: string;
    type: 'HOLIDAY' | 'LEAVE' | 'busy' | 'available' | 'tentative';
    subType?: 'NATIONAL' | 'COMPANY' | 'SICK' | 'CASUAL' | 'WFH' | 'OTHER';
    startDate: string;
    endDate: string;
    start?: Date;
    end?: Date;
    isAllDay?: boolean;
    resourceId?: string;
    userId?: string;
    notes?: string;
    createdBy?: string;
    createdAt: string;
}

export interface InvoiceItem {
    id: string;
    description: string;
    quantity: number;
    unitPrice: number;
    amount: number;
    timeEntryId?: string;
}

export interface PaymentRecord {
    id: string;
    amount: number;
    date: string;
    mode: 'BANK_TRANSFER' | 'UPI' | 'CASH' | 'CHEQUE' | 'ONLINE';
    referenceNo?: string;
    notes?: string;
}

export interface Invoice {
    id: string;
    invoiceNo: string;
    clientId: string;
    clientName: string;
    projectId?: string;
    projectName?: string;
    date: string;
    dueDate?: string;
    currency: 'USD' | 'INR';
    status: 'DRAFT' | 'SENT' | 'PAID' | 'PARTIAL' | 'OVERDUE' | 'CANCELLED';
    items: InvoiceItem[];
    subtotal: number;
    taxAmount: number;
    discount?: number;
    totalAmount: number;
    paidAmount: number;
    balanceAmount: number;
    notes?: string;
    createdBy?: string;
    createdAt?: string;
    payments: PaymentRecord[];
    type?: string;
}

export interface ApprovalEntry {
    id: string;
    date: string;
    projectId: string;
    projectName: string;
    categoryId: string;
    categoryName: string;
    durationMinutes: number;
    durationSeconds?: number;
    durationMs?: number;
    isBillable: boolean;
    status: TimeEntryStatus;
    description?: string;
    startTime?: string | null;
    endTime?: string | null;
}

export interface ApprovalRequest {
    id: string;
    employeeId: string;
    employeeName: string;
    avatarInitials: string;
    weekStartDate?: string;
    weekEndDate?: string;
    weekRange: string;
    submittedOn: string;
    submittedAt?: string;
    status: 'PENDING' | 'SUBMITTED' | 'APPROVED' | 'REJECTED' | 'OVERDUE';
    totalHours: number;
    billableHours: number;
    nonBillableHours: number;
    totalSeconds?: number;
    billableSeconds?: number;
    nonBillableSeconds?: number;
    projectCount: number;
    projects: string[];
    projectIds?: string[];
    approvedBy?: string;
    lastUpdated?: string;
    remarks?: string;
    costRate?: number;
    totalCost?: number;
    billableValue?: number;
    entries?: ApprovalEntry[];
}

export interface PayrollRun {
    id: string;
    period: string;
    status: 'DRAFT' | 'LOCKED' | 'PAID';
    totalEmployees: number;
    totalPayable: number;
    totalApprovedHours: number;
    generatedAt: string;
    generatedBy: string;
    isLocked: boolean;
}

export interface PayrollRecord {
    id: string;
    payrollRunId: string;
    employeeId: string;
    employeeName: string;
    designation: string;
    department: string;
    joinDate: string;
    totalHours: number;
    approvedHours: number;
    billableHours: number;
    nonBillableHours: number;
    rateType: 'HOURLY' | 'MONTHLY';
    hourlyRate: number;
    basePay: number;
    overtimeHours: number;
    overtimeAmount: number;
    bonus: number;
    deductions: number;
    totalPayable: number;
    status: 'DRAFT' | 'APPROVED' | 'PAID' | 'HOLD';
}
