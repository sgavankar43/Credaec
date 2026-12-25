import React, { useCallback, useEffect, useState } from 'react';
import { Calendar, Download, FileSpreadsheet, ShieldCheck, Users } from 'lucide-react';
import {
    Bar,
    BarChart,
    CartesianGrid,
    Legend,
    ResponsiveContainer,
    Tooltip,
    XAxis,
    YAxis,
} from 'recharts';
import type { PayoutLedgerEntry, SixMonthAuditReport } from '../../types/schema';
import { pmsService } from '../../services/pmsService';
import { useToast } from '../../hooks/useToast';
import { formatCurrency } from '../../lib/currency';
import { downloadCsv } from '../../lib/csv';

function formatIsoDate(d: Date): string {
    return d.toISOString().slice(0, 10);
}

function getDefaultSixMonthWindow(): { startDate: string; endDate: string } {
    const end = new Date();
    const start = new Date();
    start.setMonth(start.getMonth() - 6);
    return { startDate: formatIsoDate(start), endDate: formatIsoDate(end) };
}

export const SixMonthAuditPage: React.FC = () => {
    const { showToast } = useToast();
    const initial = getDefaultSixMonthWindow();

    const [startDate, setStartDate] = useState(initial.startDate);
    const [endDate, setEndDate] = useState(initial.endDate);
    const [activeTab, setActiveTab] = useState<'CLIENTS' | 'EMPLOYEES' | 'LEDGER'>('CLIENTS');
    const [report, setReport] = useState<SixMonthAuditReport | null>(null);
    const [ledger, setLedger] = useState<PayoutLedgerEntry[]>([]);
    const [loading, setLoading] = useState(true);

    const loadAudit = useCallback(async (s: string, e: string) => {
        if (!s || !e || e < s) {
            setReport(null);
            showToast('Audit end date cannot be before start date', 'error');
            return;
        }
        setLoading(true);
        try {
            const [auditRes, ledgerRes] = await Promise.all([
                pmsService.getSixMonthAudit(s, e),
                pmsService.getPayoutLedger(),
            ]);
            setReport(auditRes);
            setLedger(Array.isArray(ledgerRes) ? ledgerRes : []);
        } catch (err) {
            setReport(null);
            showToast(err instanceof Error ? err.message : 'Failed to run 6-month audit', 'error');
        } finally {
            setLoading(false);
        }
    }, [showToast]);

    useEffect(() => {
        loadAudit(startDate, endDate);
    }, [loadAudit, startDate, endDate]);

    const applyPreset = (preset: 'LAST_6M' | 'H1' | 'H2') => {
        const year = new Date().getFullYear();
        if (preset === 'H1') {
            setStartDate(`${year}-01-01`);
            setEndDate(`${year}-06-30`);
        } else if (preset === 'H2') {
            setStartDate(`${year}-07-01`);
            setEndDate(`${year}-12-31`);
        } else {
            const w = getDefaultSixMonthWindow();
            setStartDate(w.startDate);
            setEndDate(w.endDate);
        }
    };

    const exportClientsCsv = () => {
        if (!report) return;
        downloadCsv(
            `credence-6month-client-audit-${startDate}-to-${endDate}.csv`,
            [
                'Client',
                'Company',
                'Country',
                'Projects Delivered',
                'Total Revenue (INR)',
                'Base Payouts (INR)',
                'CR Payouts (INR)',
                'Total Payout Cost (INR)',
                'Net Profit (INR)',
                'Margin %',
                'Total CRs',
                'Unbilled CRs',
                'Unbilled CR Ratio %',
            ],
            report.clientReport.map(r => [
                r.clientName,
                r.companyName,
                r.country,
                r.projectsDelivered,
                r.totalRevenueBase,
                r.basePayouts,
                r.crPayouts,
                r.totalPayoutCost,
                r.netProfit,
                r.profitMarginPercent,
                r.totalChangeRequests,
                r.unbilledChangeRequests,
                r.unbilledChangeRatioPercent,
            ]),
        );
    };

    const exportEmployeesCsv = () => {
        if (!report) return;
        downloadCsv(
            `credence-6month-employee-audit-${startDate}-to-${endDate}.csv`,
            [
                'Employee Code',
                'Full Name',
                'Department',
                'Projects Handled',
                'Allocated Base Hrs',
                'Actual Base Hrs',
                'CR Hrs',
                'Total Hrs Worked',
                'Base Pay Earned (INR)',
                'CR Pay Earned (INR)',
                'Total Earned (INR)',
                'Effective Hourly Cost (INR)',
                'Estimation Accuracy Ratio',
                'CRs Handled',
            ],
            report.employeeReport.map(e => [
                e.employeeCode,
                e.fullName,
                e.department,
                e.projectsHandled,
                e.allocatedBaseHours,
                e.actualBaseHours,
                e.changeRequestHours,
                e.totalHoursWorked,
                e.basePayEarned,
                e.changeRequestPayEarned,
                e.totalEarned,
                e.effectiveHourlyCost,
                e.estimationAccuracyRatio ?? '',
                e.changeRequestsHandled,
            ]),
        );
    };

    return (
        <div className="erp-page">
            <div className="erp-page-header">
                <div>
                    <h1 className="erp-page-title">Audit Report</h1>
                    <p className="erp-page-subtitle">
                        Semi-annual financial reconciliation across client FX revenue, goodwill scope creep, and team
                        effective hourly ROI.
                    </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    <button
                        type="button"
                        onClick={activeTab === 'EMPLOYEES' ? exportEmployeesCsv : exportClientsCsv}
                        disabled={!report}
                        className="erp-btn erp-btn-secondary"
                    >
                        <Download className="w-4 h-4" />
                        Export CSV
                    </button>
                </div>
            </div>

            <div className="erp-panel p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-medium text-muted-ink inline-flex items-center gap-1.5 mr-1">
                        <Calendar className="w-4 h-4" />
                        Audit Window:
                    </span>
                    <button
                        type="button"
                        onClick={() => applyPreset('LAST_6M')}
                        className="erp-btn erp-btn-secondary text-xs px-3 py-1"
                    >
                        Rolling 6 Months
                    </button>
                    <button
                        type="button"
                        onClick={() => applyPreset('H1')}
                        className="erp-btn erp-btn-secondary text-xs px-3 py-1"
                    >
                        H1 (Jan-Jun)
                    </button>
                    <button
                        type="button"
                        onClick={() => applyPreset('H2')}
                        className="erp-btn erp-btn-secondary text-xs px-3 py-1"
                    >
                        H2 (Jul-Dec)
                    </button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    <input
                        type="date"
                        value={startDate}
                        onChange={e => setStartDate(e.target.value)}
                        className="erp-input w-auto text-xs"
                        aria-label="Audit start date"
                    />
                    <span className="text-xs text-muted-ink">to</span>
                    <input
                        type="date"
                        value={endDate}
                        onChange={e => setEndDate(e.target.value)}
                        className="erp-input w-auto text-xs"
                        aria-label="Audit end date"
                    />
                </div>
            </div>

            {report && (
                <div className="erp-ledger">
                    <div className="erp-ledger-cell">
                        <span className="erp-ledger-label">Window Revenue (INR)</span>
                        <div className="erp-ledger-value text-ink">
                            {formatCurrency(report.summary.totalRevenueBase, 'INR', 0)}
                        </div>
                        <span className="text-xs text-muted-ink">
                            {report.auditWindow.startDate} to {report.auditWindow.endDate}
                        </span>
                    </div>
                    <div className="erp-ledger-cell">
                        <span className="erp-ledger-label">Total Team Payout Cost</span>
                        <div className="erp-ledger-value text-ink">
                            {formatCurrency(report.summary.totalPayoutCost, 'INR', 0)}
                        </div>
                        <span className="text-xs text-muted-ink">
                            {report.summary.totalHoursLogged.toFixed(1)}h logged in window
                        </span>
                    </div>
                    <div className="erp-ledger-cell">
                        <span className="erp-ledger-label">Net Profit &amp; Margin</span>
                        <div
                            className={`erp-ledger-value ${
                                report.summary.netProfit >= 0 ? 'text-success' : 'text-error'
                            }`}
                        >
                            {formatCurrency(report.summary.netProfit, 'INR', 0)}
                        </div>
                        <span className="text-xs text-muted-ink">
                            {report.summary.overallMarginPercent.toFixed(1)}% weighted margin
                        </span>
                    </div>
                    <div className="erp-ledger-cell">
                        <span className="erp-ledger-label">Scope Creep Monitor</span>
                        <div className="erp-ledger-value text-ink">
                            {report.summary.unbilledChangeRequests} / {report.summary.totalChangeRequests}
                        </div>
                        <span className="text-xs text-muted-ink">Unbilled CRs out of total CRs</span>
                    </div>
                </div>
            )}

            {report && !loading && (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    <div className="erp-panel p-5 h-80 flex flex-col">
                        <div className="mb-3 pb-2 border-b border-rule">
                            <h2 className="text-sm font-semibold text-ink">Client Revenue, Cost &amp; Net Profit</h2>
                            <p className="text-xs text-muted-ink">Server-computed totals in INR for selected window</p>
                        </div>
                        {report.clientReport.length === 0 ? (
                            <div className="flex-1 flex items-center justify-center text-xs text-muted-ink">
                                No client profitability data in this window.
                            </div>
                        ) : (
                            <div className="flex-1 min-h-0 w-full">
                                <ResponsiveContainer width="100%" height="100%">
                                    <BarChart
                                        data={report.clientReport.map(c => ({
                                            name: c.clientName.length > 18 ? `${c.clientName.slice(0, 17)}…` : c.clientName,
                                            revenue: c.totalRevenueBase,
                                            cost: c.totalPayoutCost,
                                            netProfit: c.netProfit,
                                        }))}
                                        margin={{ top: 8, right: 12, left: 0, bottom: 0 }}
                                    >
                                        <CartesianGrid strokeDasharray="3 3" stroke="var(--color-rule)" />
                                        <XAxis dataKey="name" tick={{ fontSize: 11, fill: 'var(--color-muted)' }} />
                                        <YAxis tick={{ fontSize: 11, fill: 'var(--color-muted)' }} />
                                        <Tooltip formatter={value => formatCurrency(Number(value || 0), 'INR', 0)} />
                                        <Legend wrapperStyle={{ fontSize: 11 }} />
                                        <Bar dataKey="revenue" name="Revenue" fill="var(--color-accent)" radius={[2, 2, 0, 0]} />
                                        <Bar dataKey="cost" name="Delivery Cost" fill="var(--color-signal)" radius={[2, 2, 0, 0]} />
                                        <Bar dataKey="netProfit" name="Net Profit" fill="var(--color-success)" radius={[2, 2, 0, 0]} />
                                    </BarChart>
                                </ResponsiveContainer>
                            </div>
                        )}
                    </div>

                    <div className="erp-panel p-5 h-80 flex flex-col">
                        <div className="mb-3 pb-2 border-b border-rule">
                            <h2 className="text-sm font-semibold text-ink">Employee Pay Mix (Base + Change Pay)</h2>
                            <p className="text-xs text-muted-ink">Stacked INR compensation with hourly ROI tooltip</p>
                        </div>
                        {report.employeeReport.length === 0 ? (
                            <div className="flex-1 flex items-center justify-center text-xs text-muted-ink">
                                No employee compensation data in this window.
                            </div>
                        ) : (
                            <div className="flex-1 min-h-0 w-full">
                                <ResponsiveContainer width="100%" height="100%">
                                    <BarChart
                                        data={report.employeeReport.map(emp => ({
                                            name: emp.fullName.length > 16 ? `${emp.fullName.slice(0, 15)}…` : emp.fullName,
                                            fullName: emp.fullName,
                                            basePay: emp.basePayEarned,
                                            changePay: emp.changeRequestPayEarned,
                                            effectiveHourlyCost: emp.effectiveHourlyCost,
                                            totalHours: emp.totalHoursWorked,
                                        }))}
                                        margin={{ top: 8, right: 12, left: 0, bottom: 0 }}
                                    >
                                        <CartesianGrid strokeDasharray="3 3" stroke="var(--color-rule)" />
                                        <XAxis dataKey="name" tick={{ fontSize: 11, fill: 'var(--color-muted)' }} />
                                        <YAxis tick={{ fontSize: 11, fill: 'var(--color-muted)' }} />
                                        <Tooltip
                                            content={({ active, payload }) => {
                                                if (!active || !payload?.length) return null;
                                                const row = payload[0].payload as {
                                                    fullName: string;
                                                    basePay: number;
                                                    changePay: number;
                                                    effectiveHourlyCost: number;
                                                    totalHours: number;
                                                };
                                                return (
                                                    <div className="bg-paper border border-rule rounded p-2.5 text-xs shadow-sm space-y-0.5">
                                                        <div className="font-semibold text-ink">{row.fullName}</div>
                                                        <div className="text-ink-2">
                                                            Base Pay: {formatCurrency(row.basePay, 'INR', 0)}
                                                        </div>
                                                        <div className="text-ink-2">
                                                            Change Pay: {formatCurrency(row.changePay, 'INR', 0)}
                                                        </div>
                                                        <div className="text-muted-ink pt-1 border-t border-rule">
                                                            Hours: {Number(row.totalHours).toFixed(1)}h · Eff. Rate:{' '}
                                                            {formatCurrency(row.effectiveHourlyCost, 'INR', 0)}/hr
                                                        </div>
                                                    </div>
                                                );
                                            }}
                                        />
                                        <Legend wrapperStyle={{ fontSize: 11 }} />
                                        <Bar
                                            dataKey="basePay"
                                            stackId="pay"
                                            name="Base Pay"
                                            fill="var(--color-accent)"
                                            radius={[0, 0, 0, 0]}
                                        />
                                        <Bar
                                            dataKey="changePay"
                                            stackId="pay"
                                            name="Change Pay"
                                            fill="var(--color-signal)"
                                            radius={[2, 2, 0, 0]}
                                        />
                                    </BarChart>
                                </ResponsiveContainer>
                            </div>
                        )}
                    </div>
                </div>
            )}

            <div className="erp-panel overflow-hidden">
                <div className="flex flex-wrap items-center gap-2 px-4 py-3 border-b border-rule bg-paper-2/50">
                    <button
                        type="button"
                        onClick={() => setActiveTab('CLIENTS')}
                        className={`erp-btn text-xs whitespace-nowrap ${
                            activeTab === 'CLIENTS' ? 'erp-btn-primary' : 'erp-btn-secondary'
                        }`}
                    >
                        <FileSpreadsheet className="w-3.5 h-3.5" />
                        Client Profitability
                    </button>
                    <button
                        type="button"
                        onClick={() => setActiveTab('EMPLOYEES')}
                        className={`erp-btn text-xs whitespace-nowrap ${
                            activeTab === 'EMPLOYEES' ? 'erp-btn-primary' : 'erp-btn-secondary'
                        }`}
                    >
                        <Users className="w-3.5 h-3.5" />
                        Employee ROI
                    </button>
                    <button
                        type="button"
                        onClick={() => setActiveTab('LEDGER')}
                        className={`erp-btn text-xs whitespace-nowrap ${
                            activeTab === 'LEDGER' ? 'erp-btn-primary' : 'erp-btn-secondary'
                        }`}
                    >
                        <ShieldCheck className="w-3.5 h-3.5" />
                        Payout Ledger ({ledger.length})
                    </button>
                </div>

                {loading ? (
                    <div className="p-10 text-center text-sm text-muted-ink">Computing audit metrics…</div>
                ) : activeTab === 'CLIENTS' && report ? (
                    <div className="overflow-x-auto">
                        <table className="erp-table">
                            <thead>
                                <tr>
                                    <th>Client Organization</th>
                                    <th className="text-right">Projects</th>
                                    <th className="text-right">Total Revenue</th>
                                    <th className="text-right">Base Payouts</th>
                                    <th className="text-right">CR Payouts</th>
                                    <th className="text-right">Net Profit</th>
                                    <th className="text-right">Margin %</th>
                                    <th className="text-right">Unbilled CR Ratio</th>
                                </tr>
                            </thead>
                            <tbody>
                                {report.clientReport.length === 0 ? (
                                    <tr>
                                        <td colSpan={8} className="p-8 text-center text-sm text-muted-ink">
                                            No client activity found for this audit window.
                                        </td>
                                    </tr>
                                ) : report.clientReport.map(r => (
                                    <tr key={r.clientId}>
                                        <td>
                                            <div className="font-semibold text-ink">{r.clientName}</div>
                                            <div className="text-xs text-muted-ink">{r.country}</div>
                                        </td>
                                        <td className="text-right font-mono">{r.projectsDelivered}</td>
                                        <td className="text-right font-mono tabular-nums font-medium text-ink">
                                            {formatCurrency(r.totalRevenueBase, 'INR', 0)}
                                        </td>
                                        <td className="text-right font-mono tabular-nums text-ink-2">
                                            {formatCurrency(r.basePayouts, 'INR', 0)}
                                        </td>
                                        <td className="text-right font-mono tabular-nums text-ink-2">
                                            {formatCurrency(r.crPayouts, 'INR', 0)}
                                        </td>
                                        <td
                                            className={`text-right font-mono tabular-nums font-semibold ${
                                                r.netProfit >= 0 ? 'text-success' : 'text-error'
                                            }`}
                                        >
                                            {formatCurrency(r.netProfit, 'INR', 0)}
                                        </td>
                                        <td className="text-right font-mono">{r.profitMarginPercent.toFixed(1)}%</td>
                                        <td className="text-right font-mono">
                                            <span
                                                className={`erp-chip ${
                                                    r.unbilledChangeRatioPercent > 40
                                                        ? 'erp-chip-warning'
                                                        : 'erp-chip-neutral'
                                                }`}
                                            >
                                                {r.unbilledChangeRequests}/{r.totalChangeRequests} (
                                                {r.unbilledChangeRatioPercent.toFixed(0)}%)
                                            </span>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                ) : activeTab === 'EMPLOYEES' && report ? (
                    <div className="overflow-x-auto">
                        <table className="erp-table">
                            <thead>
                                <tr>
                                    <th>Employee</th>
                                    <th className="text-right">Projects</th>
                                    <th className="text-right">Hours (Base / CR)</th>
                                    <th className="text-right">Base Pay</th>
                                    <th className="text-right">CR Pay</th>
                                    <th className="text-right">Total Earned</th>
                                    <th className="text-right">Eff. Hourly Cost</th>
                                    <th className="text-right">Est. Accuracy</th>
                                </tr>
                            </thead>
                            <tbody>
                                {report.employeeReport.length === 0 ? (
                                    <tr>
                                        <td colSpan={8} className="p-8 text-center text-sm text-muted-ink">
                                            No employee activity found for this audit window.
                                        </td>
                                    </tr>
                                ) : report.employeeReport.map(emp => (
                                    <tr key={emp.employeeId}>
                                        <td>
                                            <div className="font-semibold text-ink">{emp.fullName}</div>
                                            <div className="text-xs font-mono text-muted-ink">
                                                {emp.employeeCode} | {emp.department}
                                            </div>
                                        </td>
                                        <td className="text-right font-mono">{emp.projectsHandled}</td>
                                        <td className="text-right font-mono tabular-nums text-xs">
                                            <div>{emp.totalHoursWorked.toFixed(1)}h total</div>
                                            <div className="text-muted-ink">
                                                {emp.actualBaseHours.toFixed(1)}h base +{' '}
                                                {emp.changeRequestHours.toFixed(1)}h CR
                                            </div>
                                        </td>
                                        <td className="text-right font-mono tabular-nums">
                                            {formatCurrency(emp.basePayEarned, 'INR', 0)}
                                        </td>
                                        <td className="text-right font-mono tabular-nums">
                                            {formatCurrency(emp.changeRequestPayEarned, 'INR', 0)}
                                        </td>
                                        <td className="text-right font-mono tabular-nums font-semibold text-ink">
                                            {formatCurrency(emp.totalEarned, 'INR', 0)}
                                        </td>
                                        <td className="text-right font-mono tabular-nums text-ink-2">
                                            {formatCurrency(emp.effectiveHourlyCost, 'INR', 0)}/hr
                                        </td>
                                        <td className="text-right font-mono">
                                            {emp.estimationAccuracyRatio !== null
                                                ? `${(emp.estimationAccuracyRatio * 100).toFixed(0)}%`
                                                : 'N/A'}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="erp-table">
                            <thead>
                                <tr>
                                    <th>Date</th>
                                    <th>Employee</th>
                                    <th>Project</th>
                                    <th>Payout Type</th>
                                    <th className="text-right">Amount (INR)</th>
                                    <th>Status</th>
                                </tr>
                            </thead>
                            <tbody>
                                {ledger.map(item => (
                                    <tr key={item.id}>
                                        <td className="font-mono text-xs text-ink-2">
                                            {item.createdAt ? item.createdAt.slice(0, 10) : '-'}
                                        </td>
                                        <td>
                                            <div className="font-medium text-ink">{item.employeeName}</div>
                                            <div className="text-[11px] font-mono text-muted-ink">
                                                {item.employeeCode}
                                            </div>
                                        </td>
                                        <td>
                                            <div className="text-xs font-mono text-accent">{item.projectCode}</div>
                                            <div className="text-xs text-ink-2">{item.projectTitle}</div>
                                        </td>
                                        <td>
                                            <span
                                                className={`erp-chip ${
                                                    item.payoutType === 'LAST_MINUTE_CHANGE_PAY'
                                                        ? 'erp-chip-warning'
                                                        : 'erp-chip-neutral'
                                                }`}
                                            >
                                                {item.payoutType}
                                            </span>
                                        </td>
                                        <td className="text-right font-mono tabular-nums font-semibold text-ink">
                                            {formatCurrency(item.amountBase, 'INR', 0)}
                                        </td>
                                        <td>
                                            <span
                                                className={`erp-chip ${
                                                    item.status === 'PAID'
                                                        ? 'erp-chip-success'
                                                        : item.status === 'APPROVED'
                                                          ? 'erp-chip-accent'
                                                          : 'erp-chip-neutral'
                                                }`}
                                            >
                                                {item.status}
                                            </span>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>
        </div>
    );
};
