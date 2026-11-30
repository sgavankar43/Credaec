import { apiClient } from './apiClient';

export interface CompanyConfig {
    name: string;
    logoUrl?: string; // Optional
    email?: string;
    address: string;
    city: string;
    state: string;
    country: string;
    timezone: string;
    weekStartDay: 'MONDAY' | 'SUNDAY';
    workingDays: string[]; // e.g. ['MON', 'TUE', '...']
    currency: 'USD' | 'INR' | 'EUR';
    secondaryCurrency?: string;
}

export interface TimesheetConfig {
    minHoursPerDay?: number;
    maxHoursPerDay: number;
    allowFutureEntries: boolean;
    allowBackdatedEntries: boolean;
    requireDescription: boolean;
    autoSubmitWeekly: boolean; // Sunday 11:59 PM
    approvalMode: 'SINGLE_LEVEL' | 'MULTI_LEVEL';
}

export interface BillingConfig {
    invoicePrefix: string;
    startingNumber: string;
    defaultPaymentTerms: 'NET7' | 'NET15' | 'NET30';
    defaultTaxPercentage: number;
    invoiceNotesTemplate: string;
    blockInvoicingForPending: boolean;
}

export interface ProjectClientConfig {
    requireClientContact: boolean;
    enableClientCategories: boolean;
    defaultProjectStatus: 'ACTIVE' | 'PLANNING' | 'ON_HOLD';
    defaultBudgetType: 'HOURS' | 'FEES' | 'NONE';
    allowMultiProjectAssignment: boolean;
    requireProjectManager: boolean;
}

export interface PayrollConfig {
    defaultRateType: 'HOURLY' | 'MONTHLY';
    payrollCycle: 'MONTHLY' | 'BI_WEEKLY';
    lockPayrollAfterGeneration: boolean;
}

export interface SecurityConfig {
    minPasswordLength: number;
    sessionTimeoutMinutes: number;
    forceLogoutAfterDays: number;
    twoFactorEnabled: boolean;
    allowAdminRoleSwitch: boolean;
}

export interface AppSettings {
    company: CompanyConfig;
    timesheet: TimesheetConfig;
    billing: BillingConfig;
    projects: ProjectClientConfig;
    payroll: PayrollConfig;
    security: SecurityConfig;
    notifications: {
        emailAlerts: boolean;
        inAppAlerts: boolean;
        remindPendingApprovals: boolean;
    };
}

export const DEFAULT_SETTINGS: AppSettings = {
    company: {
        name: 'Credence AEC Innovations',
        email: 'info@credaec.in',
        address: 'Mumbai',
        city: 'Mumbai',
        state: 'Maharashtra',
        country: 'India',
        timezone: 'Asia/Kolkata',
        weekStartDay: 'MONDAY',
        workingDays: ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'],
        currency: 'INR'
    },
    timesheet: {
        maxHoursPerDay: 16,
        allowFutureEntries: false,
        allowBackdatedEntries: true,
        requireDescription: true,
        autoSubmitWeekly: false,
        approvalMode: 'SINGLE_LEVEL'
    },
    billing: {
        invoicePrefix: 'INV-',
        startingNumber: '0001',
        defaultPaymentTerms: 'NET30',
        defaultTaxPercentage: 0,
        invoiceNotesTemplate: 'Thank you for your business.',
        blockInvoicingForPending: true
    },
    projects: {
        requireClientContact: true,
        enableClientCategories: false,
        defaultProjectStatus: 'ACTIVE',
        defaultBudgetType: 'HOURS',
        allowMultiProjectAssignment: true,
        requireProjectManager: false
    },
    payroll: {
        defaultRateType: 'HOURLY',
        payrollCycle: 'MONTHLY',
        lockPayrollAfterGeneration: true
    },
    security: {
        minPasswordLength: 8,
        sessionTimeoutMinutes: 30,
        forceLogoutAfterDays: 7,
        twoFactorEnabled: false,
        allowAdminRoleSwitch: true
    },
    notifications: {
        emailAlerts: true,
        inAppAlerts: true,
        remindPendingApprovals: true
    }
};

export const settingsService = {
    getSettings: async (): Promise<AppSettings> => {
        const stored = await apiClient.get<Partial<AppSettings>>('/settings').catch(() => ({}) as Partial<AppSettings>);
        return { ...DEFAULT_SETTINGS, ...stored };
    },

    updateSettings: async (newSettings: Partial<AppSettings>): Promise<AppSettings> => {
        await apiClient.put('/settings', newSettings);
        return settingsService.getSettings();
    },

    updateSection: async <K extends keyof AppSettings>(section: K, data: Partial<AppSettings[K]>): Promise<AppSettings> => {
        const current = await settingsService.getSettings();
        const updatedSection = { ...current[section], ...data };
        await apiClient.put('/settings', { [section]: updatedSection });
        return settingsService.getSettings();
    }
};
