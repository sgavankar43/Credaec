import React, { useState, useEffect } from 'react';
import ReportsLayout from '../../../components/admin/reports/ReportsLayout';
import EmployeeProductivityReport from '../../../components/admin/reports/tabs/EmployeeProductivityReport';
import ProjectPerformanceReport from '../../../components/admin/reports/tabs/ProjectPerformanceReport';
import ClientSummaryReport from '../../../components/admin/reports/tabs/ClientSummaryReport';
import CategoryBreakdownReport from '../../../components/admin/reports/tabs/CategoryBreakdownReport';
import TimesheetApprovalReport from '../../../components/admin/reports/tabs/TimesheetApprovalReport';
import {
    buildReportDataset,
    buildReportCsv,
    downloadCsv,
    DEFAULT_REPORT_FILTERS,
} from '../../../services/reportData';
import type { ReportTabId, ReportsFilters, ReportDataset } from '../../../services/reportData';
import { useToast } from '../../../hooks/useToast';

const AdminReportsPage: React.FC = () => {
    const [activeTab, setActiveTab] = useState<ReportTabId>('productivity');
    const [filters, setFilters] = useState<ReportsFilters>(DEFAULT_REPORT_FILTERS);
    const [dataVersion, setDataVersion] = useState(0);
    const { success, info } = useToast();

    const [dataset, setDataset] = useState<ReportDataset>({
        rangeLabel: '',
        entries: [],
        employees: [],
        projects: [],
        clients: [],
        categories: [],
        approvals: [],
        totals: { totalMinutes: 0, billableMinutes: 0, nonBillableMinutes: 0, utilization: 0, employeeCount: 0, projectCount: 0, categoryCount: 0, entryCount: 0 },
        prevTotals: { totalMinutes: 0, billableMinutes: 0, nonBillableMinutes: 0, utilization: 0, employeeCount: 0, projectCount: 0, categoryCount: 0, entryCount: 0 },
        finance: { usdInvoiced: 0, usdOutstanding: 0, inrInvoiced: 0, inrOutstanding: 0, activeClients: 0, totalClients: 0, activeProjects: 0, totalProjects: 0 },
    });

    useEffect(() => {
        buildReportDataset(filters).then(setDataset).catch(() => {});
    }, [filters, dataVersion]);

    const refreshData = () => {
        setDataVersion(v => v + 1);
        info('Report data refreshed.');
    };

    const handleExport = () => {
        const { filename, csv } = buildReportCsv(activeTab, dataset);
        downloadCsv(filename, csv);
        success(`Exported ${filename}.`);
    };

    const renderActiveTab = () => {
        switch (activeTab) {
            case 'projects':
                return <ProjectPerformanceReport dataset={dataset} />;
            case 'clients':
                return <ClientSummaryReport dataset={dataset} />;
            case 'categories':
                return <CategoryBreakdownReport dataset={dataset} />;
            case 'approvals':
                return <TimesheetApprovalReport dataset={dataset} onDataChange={() => setDataVersion(v => v + 1)} />;
            case 'productivity':
            default:
                return <EmployeeProductivityReport dataset={dataset} />;
        }
    };

    return (
        <ReportsLayout
            activeTab={activeTab}
            onTabChange={setActiveTab}
            filters={filters}
            onFilterChange={setFilters}
            dataset={dataset}
            onRefresh={refreshData}
            onExport={handleExport}
        >
            {renderActiveTab()}
        </ReportsLayout>
    );
};

export default AdminReportsPage;
