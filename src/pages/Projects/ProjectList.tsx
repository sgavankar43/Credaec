import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
    Edit2,
    FolderKanban,
    GitPullRequest,
    Plus,
    Search,
    Trash2,
    Users,
} from 'lucide-react';
import type { Client, Project, ProjectStatus } from '../../types/schema';
import { pmsService } from '../../services/pmsService';
import { useToast } from '../../hooks/useToast';
import { formatCurrency } from '../../lib/currency';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';

export const ProjectList: React.FC = () => {
    const navigate = useNavigate();
    const { showToast } = useToast();

    const [projects, setProjects] = useState<Project[]>([]);
    const [clients, setClients] = useState<Client[]>([]);
    const [loading, setLoading] = useState(true);
    const [searchQuery, setSearchQuery] = useState('');
    const [statusFilter, setStatusFilter] = useState<'ALL' | ProjectStatus>('ALL');
    const [clientFilter, setClientFilter] = useState('ALL');
    const [deleteTarget, setDeleteTarget] = useState<Project | null>(null);

    const loadData = useCallback(async () => {
        setLoading(true);
        try {
            const [projList, clientList] = await Promise.all([
                pmsService.listAdminProjects(),
                pmsService.listClients(),
            ]);
            setProjects(Array.isArray(projList) ? projList : []);
            setClients(Array.isArray(clientList) ? clientList : []);
        } catch (err) {
            showToast(err instanceof Error ? err.message : 'Failed to load projects', 'error');
        } finally {
            setLoading(false);
        }
    }, [showToast]);

    useEffect(() => {
        loadData();
    }, [loadData]);

    const filtered = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        return projects.filter(p => {
            if (statusFilter !== 'ALL' && p.status !== statusFilter) return false;
            if (clientFilter !== 'ALL' && p.clientId !== clientFilter) return false;
            if (!q) return true;
            return (
                p.projectCode.toLowerCase().includes(q) ||
                p.title.toLowerCase().includes(q) ||
                (p.clientName || '').toLowerCase().includes(q)
            );
        });
    }, [projects, searchQuery, statusFilter, clientFilter]);

    const totals = useMemo(() => {
        const revenue = filtered.reduce((s, p) => s + Number(p.totalRevenueBase ?? 0), 0);
        const payouts = filtered.reduce((s, p) => s + Number(p.totalPayouts ?? 0), 0);
        const profit = filtered.reduce((s, p) => s + Number(p.netProfit ?? 0), 0);
        const margin = revenue > 0 ? (profit / revenue) * 100 : 0;
        const totalCRs = filtered.reduce((s, p) => s + Number(p.crCount || 0), 0);
        return { revenue, payouts, profit, margin, totalCRs };
    }, [filtered]);

    const handleConfirmDelete = async () => {
        if (!deleteTarget) return;
        try {
            await pmsService.deleteProject(deleteTarget.id);
            showToast(`Deleted project ${deleteTarget.projectCode}`, 'success');
            setDeleteTarget(null);
            await loadData();
        } catch (err) {
            showToast(err instanceof Error ? err.message : 'Failed to delete project', 'error');
            setDeleteTarget(null);
        }
    };

    return (
        <div className="erp-page">
            <div className="erp-page-header">
                <div>
                    <h1 className="erp-page-title">Projects</h1>
                    <p className="erp-page-subtitle">
                        Client-grouped delivery ledger with locked FX revenue, fixed team pay, and last-minute change orders.
                    </p>
                </div>
                <Link to="/admin/projects/new" className="erp-btn erp-btn-primary">
                    <Plus className="w-4 h-4" />
                    Setup New Project
                </Link>
            </div>

            <div className="erp-ledger">
                <div className="erp-ledger-cell">
                    <span className="erp-ledger-label">Filtered Projects</span>
                    <div className="erp-ledger-value text-ink">{filtered.length}</div>
                    <span className="text-xs text-muted-ink">{totals.totalCRs} change requests logged</span>
                </div>
                <div className="erp-ledger-cell">
                    <span className="erp-ledger-label">Total Revenue (INR)</span>
                    <div className="erp-ledger-value text-ink">{formatCurrency(totals.revenue, 'INR', 0)}</div>
                    <span className="text-xs text-muted-ink">Locked base + billable CRs</span>
                </div>
                <div className="erp-ledger-cell">
                    <span className="erp-ledger-label">Committed Team Payouts</span>
                    <div className="erp-ledger-value text-ink">{formatCurrency(totals.payouts, 'INR', 0)}</div>
                    <span className="text-xs text-muted-ink">Core fixed pay + CR differential pay</span>
                </div>
                <div className="erp-ledger-cell">
                    <span className="erp-ledger-label">Net Portfolio Profit</span>
                    <div className={`erp-ledger-value ${totals.profit >= 0 ? 'text-success' : 'text-error'}`}>
                        {formatCurrency(totals.profit, 'INR', 0)}
                    </div>
                    <span className="text-xs text-muted-ink">{totals.margin.toFixed(1)}% weighted margin</span>
                </div>
            </div>

            <div className="erp-panel overflow-hidden">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 px-4 py-3 border-b border-rule bg-paper-2/50">
                    <div className="relative flex-1 max-w-md">
                        <Search className="w-4 h-4 text-muted-ink absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                            type="text"
                            value={searchQuery}
                            onChange={e => setSearchQuery(e.target.value)}
                            placeholder="Search project code, title, or client…"
                            className="erp-input w-full pl-9"
                        />
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                        <select
                            value={clientFilter}
                            onChange={e => setClientFilter(e.target.value)}
                            className="erp-select w-auto min-w-[180px]"
                            aria-label="Filter by client"
                        >
                            <option value="ALL">All Clients</option>
                            {clients.map(c => (
                                <option key={c.id} value={c.id}>
                                    {c.clientName}
                                </option>
                            ))}
                        </select>
                        <select
                            value={statusFilter}
                            onChange={e => setStatusFilter(e.target.value as 'ALL' | ProjectStatus)}
                            className="erp-select w-auto"
                            aria-label="Filter by status"
                        >
                            <option value="ALL">All Statuses</option>
                            <option value="PLANNING">PLANNING</option>
                            <option value="ACTIVE">ACTIVE</option>
                            <option value="ON_HOLD">ON_HOLD</option>
                            <option value="COMPLETED">COMPLETED</option>
                            <option value="CANCELLED">CANCELLED</option>
                        </select>
                    </div>
                </div>

                {loading ? (
                    <div className="p-8 text-center text-sm text-muted-ink">Loading project ledger…</div>
                ) : filtered.length === 0 ? (
                    <div className="p-10 text-center">
                        <FolderKanban className="w-9 h-9 text-muted-ink/40 mx-auto mb-2" />
                        <p className="text-sm font-medium text-ink">No matching projects</p>
                        <p className="text-xs text-muted-ink mt-1">
                            Create a new project with manual cost, FX rate lock, and core team allocation.
                        </p>
                    </div>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="erp-table">
                            <thead>
                                <tr>
                                    <th>Project &amp; Client</th>
                                    <th>Status</th>
                                    <th>Staffing / CRs</th>
                                    <th className="text-right">Revenue (Locked FX)</th>
                                    <th className="text-right">Payouts</th>
                                    <th className="text-right">Net Profit</th>
                                    <th className="text-right">Hours &amp; Actions</th>
                                </tr>
                            </thead>
                            <tbody>
                                {filtered.map(p => {
                                    const rev = Number(p.totalRevenueBase ?? 0);
                                    const payouts = Number(p.totalPayouts ?? 0);
                                    const profit = Number(p.netProfit ?? 0);
                                    const margin = Number(p.marginPercent ?? 0);
                                    return (
                                        <tr
                                            key={p.id}
                                            onClick={() => navigate(`/admin/projects/${p.id}`)}
                                            className="cursor-pointer hover:bg-paper-2/60 transition-colors"
                                        >
                                            <td>
                                                <div className="flex items-center gap-2 flex-wrap">
                                                    <span className="text-xs font-mono text-accent font-medium whitespace-nowrap">
                                                        {p.projectCode}
                                                    </span>
                                                    <span className="text-xs text-muted-ink truncate">
                                                        {p.clientName}
                                                    </span>
                                                </div>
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
                                            <td className="text-xs text-ink-2 whitespace-nowrap">
                                                <div className="inline-flex items-center gap-1 mr-2">
                                                    <Users className="w-3.5 h-3.5 text-muted-ink" />
                                                    <span>{p.coreTeamCount || 0} core</span>
                                                </div>
                                                <div className="inline-flex items-center gap-1 text-muted-ink">
                                                    <GitPullRequest className="w-3.5 h-3.5" />
                                                    <span>{p.crCount || 0} CR</span>
                                                </div>
                                            </td>
                                            <td className="text-right font-mono tabular-nums whitespace-nowrap">
                                                <div className="font-medium text-ink">{formatCurrency(rev, 'INR', 0)}</div>
                                                <div className="text-[11px] text-muted-ink">
                                                    {formatCurrency(p.manualProjectCost, p.currencyCode, 0)} @{' '}
                                                    {p.manualExchangeRate}
                                                </div>
                                            </td>
                                            <td className="text-right font-mono tabular-nums text-ink-2 whitespace-nowrap">
                                                {formatCurrency(payouts, 'INR', 0)}
                                            </td>
                                            <td className="text-right font-mono tabular-nums whitespace-nowrap">
                                                <div className={`font-semibold ${profit >= 0 ? 'text-success' : 'text-error'}`}>
                                                    {formatCurrency(profit, 'INR', 0)}
                                                </div>
                                                <div className="text-[11px] text-muted-ink">{margin.toFixed(1)}%</div>
                                            </td>
                                            <td className="text-right whitespace-nowrap">
                                                <div
                                                    className="inline-flex items-center justify-end gap-2"
                                                    onClick={e => e.stopPropagation()}
                                                >
                                                    <div className="font-mono tabular-nums text-xs text-ink text-right">
                                                        <div>{(p.hoursLogged || 0).toFixed(1)}h</div>
                                                        <div className="text-muted-ink">/{p.estimatedHours}h</div>
                                                    </div>
                                                    <button
                                                        type="button"
                                                        onClick={() => navigate(`/admin/projects/${p.id}/edit`)}
                                                        className="p-1.5 rounded text-muted-ink hover:text-accent hover:bg-paper-2"
                                                        title="Edit project setup"
                                                    >
                                                        <Edit2 className="w-4 h-4" />
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => setDeleteTarget(p)}
                                                        className="p-1.5 rounded text-muted-ink hover:text-error hover:bg-paper-2"
                                                        title="Delete project"
                                                    >
                                                        <Trash2 className="w-4 h-4" />
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>

            <ConfirmDialog
                isOpen={Boolean(deleteTarget)}
                title="Delete Project"
                message={`Delete "${deleteTarget?.projectCode}: ${deleteTarget?.title}" and its assignments/logs?`}
                confirmLabel="Delete Project"
                confirmVariant="danger"
                onConfirm={handleConfirmDelete}
                onCancel={() => setDeleteTarget(null)}
            />
        </div>
    );
};
