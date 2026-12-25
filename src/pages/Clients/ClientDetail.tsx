import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
    ArrowLeft,
    Building2,
    FolderKanban,
    Globe,
    Mail,
    Phone,
    Plus,
} from 'lucide-react';
import type { ClientProjectsResponse } from '../../types/schema';
import { pmsService } from '../../services/pmsService';
import { useToast } from '../../hooks/useToast';
import { formatCurrency } from '../../lib/currency';

export const ClientDetail: React.FC = () => {
    const { id } = useParams<{ id: string }>();
    const navigate = useNavigate();
    const { showToast } = useToast();

    const [data, setData] = useState<ClientProjectsResponse | null>(null);
    const [loading, setLoading] = useState(true);

    const loadClientWorkspace = useCallback(async () => {
        if (!id) return;
        setLoading(true);
        try {
            const res = await pmsService.getClientProjects(id);
            setData(res);
        } catch (err) {
            showToast(err instanceof Error ? err.message : 'Failed to load client workspace', 'error');
        } finally {
            setLoading(false);
        }
    }, [id, showToast]);

    useEffect(() => {
        loadClientWorkspace();
    }, [loadClientWorkspace]);

    if (loading) {
        return (
            <div className="erp-page">
                <div className="erp-panel p-10 text-center text-sm text-muted-ink">Loading client workspace…</div>
            </div>
        );
    }

    if (!data) {
        return (
            <div className="erp-page">
                <div className="erp-panel p-10 text-center">
                    <p className="text-sm font-medium text-ink">Client organization not found.</p>
                    <button
                        type="button"
                        onClick={() => navigate('/admin/clients')}
                        className="erp-btn erp-btn-secondary mt-4"
                    >
                        Back to Clients
                    </button>
                </div>
            </div>
        );
    }

    const { client, summary, projects } = data;

    return (
        <div className="erp-page">
            <div className="erp-page-header">
                <div className="space-y-1">
                    <Link
                        to="/admin/clients"
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-ink hover:text-accent"
                    >
                        <ArrowLeft className="w-3.5 h-3.5" />
                        Back to Clients
                    </Link>
                    <div className="flex flex-wrap items-center gap-3">
                        <h1 className="erp-page-title">{client.clientName}</h1>
                        <span
                            className={`erp-chip ${
                                client.status === 'ACTIVE' ? 'erp-chip-success' : 'erp-chip-neutral'
                            }`}
                        >
                            {client.status}
                        </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-4 text-xs text-muted-ink pt-1">
                        {client.companyName && (
                            <span className="inline-flex items-center gap-1">
                                <Building2 className="w-3.5 h-3.5" />
                                {client.companyName}
                            </span>
                        )}
                        <span className="inline-flex items-center gap-1">
                            <Globe className="w-3.5 h-3.5" />
                            {client.country} ({client.defaultCurrency})
                        </span>
                        {client.email && (
                            <span className="inline-flex items-center gap-1">
                                <Mail className="w-3.5 h-3.5" />
                                {client.email}
                            </span>
                        )}
                        {client.phone && (
                            <span className="inline-flex items-center gap-1">
                                <Phone className="w-3.5 h-3.5" />
                                {client.phone}
                            </span>
                        )}
                    </div>
                </div>

                <Link
                    to={`/admin/projects/new?clientId=${encodeURIComponent(client.id)}`}
                    className="erp-btn erp-btn-primary"
                >
                    <Plus className="w-4 h-4" />
                    Setup New Project
                </Link>
            </div>

            <div className="erp-ledger">
                <div className="erp-ledger-cell">
                    <span className="erp-ledger-label">Projects Delivered / Active</span>
                    <div className="erp-ledger-value text-ink">{summary.projectsCount}</div>
                    <span className="text-xs text-muted-ink">
                        {summary.activeProjectsCount ?? 0} active · Currency: {client.defaultCurrency}
                    </span>
                </div>
                <div className="erp-ledger-cell">
                    <span className="erp-ledger-label">Cumulative Revenue (INR)</span>
                    <div className="erp-ledger-value text-ink">
                        {formatCurrency(summary.totalRevenueBase, 'INR', 0)}
                    </div>
                    <span className="text-xs text-muted-ink">
                        Base {formatCurrency(summary.baseRevenueLocked ?? 0, 'INR', 0)} + CR{' '}
                        {formatCurrency(summary.crRevenueBase ?? 0, 'INR', 0)}
                    </span>
                </div>
                <div className="erp-ledger-cell">
                    <span className="erp-ledger-label">Cumulative Team Payouts</span>
                    <div className="erp-ledger-value text-ink">
                        {formatCurrency(summary.totalPayouts, 'INR', 0)}
                    </div>
                    <span className="text-xs text-muted-ink">
                        Base {formatCurrency(summary.basePayouts ?? 0, 'INR', 0)} + CR{' '}
                        {formatCurrency(summary.crPayouts ?? 0, 'INR', 0)}
                    </span>
                </div>
                <div className="erp-ledger-cell">
                    <span className="erp-ledger-label">Client Net Profit &amp; Margin</span>
                    <div className={`erp-ledger-value ${summary.netProfit >= 0 ? 'text-success' : 'text-error'}`}>
                        {formatCurrency(summary.netProfit, 'INR', 0)}
                    </div>
                    <span className="text-xs text-muted-ink">
                        {summary.marginPercent.toFixed(1)}% gross margin · {(summary.hoursLogged ?? 0).toFixed(1)}h logged
                    </span>
                </div>
            </div>

            <div className="erp-panel overflow-hidden">
                <div className="flex items-center justify-between px-5 py-3.5 border-b border-rule bg-paper-2/40">
                    <div className="flex items-center gap-2">
                        <FolderKanban className="w-4 h-4 text-accent" />
                        <h2 className="text-sm font-semibold text-ink">Client Project History</h2>
                    </div>
                    <span className="text-xs font-mono text-muted-ink">{projects.length} projects</span>
                </div>

                {projects.length === 0 ? (
                    <div className="p-10 text-center text-sm text-muted-ink">
                        No projects created under {client.clientName} yet.
                    </div>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="erp-table">
                            <thead>
                                <tr>
                                    <th>Code & Title</th>
                                    <th>Status</th>
                                    <th>FX Contract</th>
                                    <th className="text-right">Locked Base</th>
                                    <th className="text-right">CR Revenue</th>
                                    <th className="text-right">Team Payouts</th>
                                    <th className="text-right">Net Profit</th>
                                    <th className="text-right">Hours</th>
                                </tr>
                            </thead>
                            <tbody>
                                {projects.map(p => (
                                    <tr
                                        key={p.id}
                                        onClick={() => navigate(`/admin/projects/${p.id}`)}
                                        className="cursor-pointer hover:bg-paper-2/60 transition-colors"
                                    >
                                        <td>
                                            <div className="text-xs font-mono text-accent">{p.projectCode}</div>
                                            <div className="font-semibold text-ink">{p.title}</div>
                                            <div className="text-[11px] font-mono text-muted-ink">
                                                {p.startDate || 'TBD'} → {p.endDate || 'Ongoing'}
                                            </div>
                                        </td>
                                        <td>
                                            <span
                                                className={`erp-chip ${
                                                    p.status === 'ACTIVE'
                                                        ? 'erp-chip-success'
                                                        : p.status === 'ON_HOLD'
                                                          ? 'erp-chip-warning'
                                                          : 'erp-chip-neutral'
                                                }`}
                                            >
                                                {p.status}
                                            </span>
                                        </td>
                                        <td className="font-mono text-xs text-ink-2">
                                            <div>{formatCurrency(p.manualProjectCost, p.currencyCode, 0)}</div>
                                            <div className="text-muted-ink">@ {p.manualExchangeRate} INR</div>
                                        </td>
                                        <td className="text-right font-mono tabular-nums text-ink">
                                            {formatCurrency(p.baseRevenueLocked, 'INR', 0)}
                                        </td>
                                        <td className="text-right font-mono tabular-nums text-ink-2">
                                            {formatCurrency(p.crRevenueBase || 0, 'INR', 0)}
                                        </td>
                                        <td className="text-right font-mono tabular-nums text-ink-2">
                                            {formatCurrency(p.totalPayouts || 0, 'INR', 0)}
                                        </td>
                                        <td className="text-right font-mono tabular-nums">
                                            <div className={`font-semibold ${(p.netProfit || 0) >= 0 ? 'text-success' : 'text-error'}`}>
                                                {formatCurrency(p.netProfit || 0, 'INR', 0)}
                                            </div>
                                            <div className="text-[11px] text-muted-ink">
                                                {(p.marginPercent || 0).toFixed(1)}%
                                            </div>
                                        </td>
                                        <td className="text-right font-mono tabular-nums text-ink">
                                            {(p.hoursLogged || 0).toFixed(1)} / {p.estimatedHours}h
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
