export interface PayrollFilterState {
    period: string;             // e.g. "Sep 2026"
    department: string;         // 'all' or a department name
    projectId: string;          // 'all' or a project id
    billingType: 'ALL' | 'BILLABLE' | 'NON_BILLABLE';
    status: 'ALL' | 'DRAFT' | 'APPROVED' | 'PAID' | 'HOLD';
    searchQuery: string;
}

export const periodLabel = (d: Date): string =>
    d.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });

export const getRecentPeriods = (count = 6): string[] => {
    const periods: string[] = [];
    const now = new Date();
    for (let i = 0; i < count; i++) {
        const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
        periods.push(periodLabel(d));
    }
    return periods;
};

export const createDefaultPayrollFilters = (): PayrollFilterState => ({
    period: periodLabel(new Date()),
    department: 'all',
    projectId: 'all',
    billingType: 'ALL',
    status: 'ALL',
    searchQuery: ''
});
