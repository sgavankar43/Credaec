import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
    Building2,
    Edit2,
    FolderKanban,
    Globe,
    Mail,
    Phone,
    Plus,
    Search,
    Trash2,
    X,
} from 'lucide-react';
import type { Client, ClientStatus } from '../../types/schema';
import { pmsService } from '../../services/pmsService';
import { useToast } from '../../hooks/useToast';
import { formatCurrency } from '../../lib/currency';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';

const CURRENCIES = ['USD', 'INR', 'EUR', 'GBP'];

interface ClientFormState {
    clientName: string;
    companyName: string;
    country: string;
    defaultCurrency: string;
    email: string;
    phone: string;
    status: ClientStatus;
}

const EMPTY_FORM: ClientFormState = {
    clientName: '',
    companyName: '',
    country: 'India',
    defaultCurrency: 'INR',
    email: '',
    phone: '',
    status: 'ACTIVE',
};

export const ClientList: React.FC = () => {
    const navigate = useNavigate();
    const { showToast } = useToast();

    const [clients, setClients] = useState<Client[]>([]);
    const [loading, setLoading] = useState(true);
    const [searchQuery, setSearchQuery] = useState('');
    const [statusFilter, setStatusFilter] = useState<'ALL' | ClientStatus>('ALL');

    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingClient, setEditingClient] = useState<Client | null>(null);
    const [form, setForm] = useState<ClientFormState>(EMPTY_FORM);
    const [saving, setSaving] = useState(false);

    const [deleteTarget, setDeleteTarget] = useState<Client | null>(null);

    const loadClients = useCallback(async () => {
        setLoading(true);
        try {
            const list = await pmsService.listClients();
            setClients(Array.isArray(list) ? list : []);
        } catch (err) {
            showToast(err instanceof Error ? err.message : 'Failed to load clients', 'error');
        } finally {
            setLoading(false);
        }
    }, [showToast]);

    useEffect(() => {
        loadClients();
    }, [loadClients]);

    const filtered = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        return clients.filter(c => {
            if (statusFilter !== 'ALL' && c.status !== statusFilter) return false;
            if (!q) return true;
            return (
                c.clientName.toLowerCase().includes(q) ||
                c.companyName.toLowerCase().includes(q) ||
                c.country.toLowerCase().includes(q) ||
                c.email.toLowerCase().includes(q)
            );
        });
    }, [clients, searchQuery, statusFilter]);

    const portfolioStats = useMemo(() => {
        const activeCount = clients.filter(c => c.status === 'ACTIVE').length;
        const totalRevenue = clients.reduce((s, c) => s + Number(c.totalRevenueBase ?? 0), 0);
        const totalPayouts = clients.reduce((s, c) => s + Number(c.totalPayouts ?? 0), 0);
        const netProfit = clients.reduce((s, c) => s + Number(c.netProfit ?? 0), 0);
        return { activeCount, totalRevenue, totalPayouts, netProfit };
    }, [clients]);

    const openCreate = () => {
        setEditingClient(null);
        setForm(EMPTY_FORM);
        setIsModalOpen(true);
    };

    const openEdit = (e: React.MouseEvent, client: Client) => {
        e.stopPropagation();
        setEditingClient(client);
        setForm({
            clientName: client.clientName,
            companyName: client.companyName || '',
            country: client.country || 'India',
            defaultCurrency: client.defaultCurrency || 'INR',
            email: client.email || '',
            phone: client.phone || '',
            status: client.status || 'ACTIVE',
        });
        setIsModalOpen(true);
    };

    const handleSave = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!form.clientName.trim()) {
            showToast('Client name is required', 'error');
            return;
        }
        setSaving(true);
        try {
            if (editingClient) {
                await pmsService.updateClient(editingClient.id, form);
                showToast('Client organization updated', 'success');
            } else {
                await pmsService.createClient(form);
                showToast('Client organization created', 'success');
            }
            setIsModalOpen(false);
            await loadClients();
        } catch (err) {
            showToast(err instanceof Error ? err.message : 'Failed to save client', 'error');
        } finally {
            setSaving(false);
        }
    };

    const handleConfirmDelete = async () => {
        if (!deleteTarget) return;
        try {
            await pmsService.deleteClient(deleteTarget.id);
            showToast(`Removed client ${deleteTarget.clientName}`, 'success');
            setDeleteTarget(null);
            await loadClients();
        } catch (err) {
            showToast(err instanceof Error ? err.message : 'Cannot delete client with projects', 'error');
            setDeleteTarget(null);
        }
    };

    return (
        <div className="erp-page">
            <div className="erp-page-header">
                <div>
                    <h1 className="erp-page-title">Clients</h1>
                    <p className="erp-page-subtitle">
                        Client organizations, contract currencies, and cumulative portfolio profitability.
                    </p>
                </div>
                <button type="button" onClick={openCreate} className="erp-btn erp-btn-primary">
                    <Plus className="w-4 h-4" />
                    Add Client Organization
                </button>
            </div>

            <div className="erp-ledger">
                <div className="erp-ledger-cell">
                    <span className="erp-ledger-label">Client Organizations</span>
                    <div className="erp-ledger-value text-ink">{clients.length}</div>
                    <span className="text-xs text-muted-ink">{portfolioStats.activeCount} active accounts</span>
                </div>
                <div className="erp-ledger-cell">
                    <span className="erp-ledger-label">Locked + CR Revenue</span>
                    <div className="erp-ledger-value text-ink">
                        {formatCurrency(portfolioStats.totalRevenue, 'INR', 0)}
                    </div>
                    <span className="text-xs text-muted-ink">Base currency INR</span>
                </div>
                <div className="erp-ledger-cell">
                    <span className="erp-ledger-label">Committed Team Payouts</span>
                    <div className="erp-ledger-value text-ink">
                        {formatCurrency(portfolioStats.totalPayouts, 'INR', 0)}
                    </div>
                    <span className="text-xs text-muted-ink">Project base + change requests</span>
                </div>
                <div className="erp-ledger-cell">
                    <span className="erp-ledger-label">Cumulative Net Profit</span>
                    <div className={`erp-ledger-value ${portfolioStats.netProfit >= 0 ? 'text-success' : 'text-error'}`}>
                        {formatCurrency(portfolioStats.netProfit, 'INR', 0)}
                    </div>
                    <span className="text-xs text-muted-ink">
                        {portfolioStats.totalRevenue > 0
                            ? `${((portfolioStats.netProfit / portfolioStats.totalRevenue) * 100).toFixed(1)}% portfolio margin`
                            : 'No locked revenue yet'}
                    </span>
                </div>
            </div>

            <div className="erp-panel overflow-hidden">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3 border-b border-rule bg-paper-2/50">
                    <div className="relative flex-1 max-w-md">
                        <Search className="w-4 h-4 text-muted-ink absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                            type="text"
                            value={searchQuery}
                            onChange={e => setSearchQuery(e.target.value)}
                            placeholder="Search client, country, or email…"
                            className="erp-input w-full pl-9"
                        />
                    </div>
                    <div className="flex items-center gap-2">
                        {(['ALL', 'ACTIVE', 'INACTIVE'] as const).map(st => (
                            <button
                                key={st}
                                type="button"
                                onClick={() => setStatusFilter(st)}
                                className={`erp-btn text-xs px-3 py-1.5 ${
                                    statusFilter === st ? 'erp-btn-primary' : 'erp-btn-secondary'
                                }`}
                            >
                                {st === 'ALL' ? 'All' : st === 'ACTIVE' ? 'Active' : 'Inactive'}
                            </button>
                        ))}
                    </div>
                </div>

                {loading ? (
                    <div className="p-8 text-center text-sm text-muted-ink">Loading client directory…</div>
                ) : filtered.length === 0 ? (
                    <div className="p-10 text-center">
                        <Building2 className="w-9 h-9 text-muted-ink/40 mx-auto mb-2" />
                        <p className="text-sm font-medium text-ink">No client organizations found</p>
                        <p className="text-xs text-muted-ink mt-1">
                            Create a client record to organize projects, locked FX revenue, and change orders.
                        </p>
                    </div>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="erp-table">
                            <thead>
                                <tr>
                                    <th>Client Organization</th>
                                    <th>Country &amp; FX</th>
                                    <th>Contact</th>
                                    <th className="text-right">Projects</th>
                                    <th className="text-right">Revenue / Payout</th>
                                    <th className="text-right">Net Profit</th>
                                    <th className="text-right">Status &amp; Actions</th>
                                </tr>
                            </thead>
                            <tbody>
                                {filtered.map(client => {
                                    const rev = Number(client.totalRevenueBase ?? 0);
                                    const payouts = Number(client.totalPayouts ?? 0);
                                    const profit = Number(client.netProfit ?? 0);
                                    const margin = Number(client.marginPercent ?? 0);
                                    return (
                                        <tr
                                            key={client.id}
                                            onClick={() => navigate(`/admin/clients/${client.id}`)}
                                            className="cursor-pointer hover:bg-paper-2/60 transition-colors"
                                        >
                                            <td>
                                                <div className="font-semibold text-ink">{client.clientName}</div>
                                                {client.companyName && client.companyName !== client.clientName && (
                                                    <div className="text-xs text-muted-ink">{client.companyName}</div>
                                                )}
                                            </td>
                                            <td>
                                                <div className="flex items-center gap-1.5 text-sm text-ink whitespace-nowrap">
                                                    <Globe className="w-3.5 h-3.5 text-muted-ink shrink-0" />
                                                    <span>{client.country || 'India'}</span>
                                                </div>
                                                <div className="text-xs font-mono text-muted-ink">
                                                    {client.defaultCurrency || 'INR'}
                                                </div>
                                            </td>
                                            <td>
                                                <div className="text-xs text-ink flex items-center gap-1.5">
                                                    <Mail className="w-3 h-3 text-muted-ink shrink-0" />
                                                    <span className="truncate max-w-[180px]">{client.email || 'No email'}</span>
                                                </div>
                                                {client.phone && (
                                                    <div className="text-xs text-muted-ink flex items-center gap-1.5 mt-0.5">
                                                        <Phone className="w-3 h-3 shrink-0" />
                                                        <span>{client.phone}</span>
                                                    </div>
                                                )}
                                            </td>
                                            <td className="text-right font-mono tabular-nums whitespace-nowrap">
                                                <span className="inline-flex items-center gap-1 text-ink font-medium">
                                                    <FolderKanban className="w-3.5 h-3.5 text-muted-ink" />
                                                    {client.projectsCount || 0}
                                                </span>
                                                <div className="text-[11px] text-muted-ink">
                                                    {client.activeProjectsCount || 0} active
                                                </div>
                                            </td>
                                            <td className="text-right font-mono tabular-nums whitespace-nowrap">
                                                <div className="font-medium text-ink">
                                                    {formatCurrency(rev, 'INR', 0)}
                                                </div>
                                                <div className="text-[11px] text-muted-ink">
                                                    Pay: {formatCurrency(payouts, 'INR', 0)}
                                                </div>
                                            </td>
                                            <td className="text-right font-mono tabular-nums whitespace-nowrap">
                                                <div className={`font-semibold ${profit >= 0 ? 'text-success' : 'text-error'}`}>
                                                    {formatCurrency(profit, 'INR', 0)}
                                                </div>
                                                <div className="text-[11px] text-muted-ink">{margin.toFixed(1)}% margin</div>
                                            </td>
                                            <td className="text-right whitespace-nowrap">
                                                <div
                                                    className="inline-flex items-center justify-end gap-1.5"
                                                    onClick={e => e.stopPropagation()}
                                                >
                                                    <span
                                                        className={`erp-chip ${
                                                            client.status === 'ACTIVE' ? 'erp-chip-success' : 'erp-chip-neutral'
                                                        }`}
                                                    >
                                                        {client.status}
                                                    </span>
                                                    <button
                                                        type="button"
                                                        onClick={e => openEdit(e, client)}
                                                        className="p-1.5 rounded text-muted-ink hover:text-accent hover:bg-paper-2"
                                                        title="Edit client"
                                                    >
                                                        <Edit2 className="w-4 h-4" />
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => setDeleteTarget(client)}
                                                        className="p-1.5 rounded text-muted-ink hover:text-error hover:bg-paper-2"
                                                        title="Delete client"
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

            {isModalOpen && (
                <div className="erp-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="client-modal-title">
                    <div className="erp-modal max-w-lg w-full">
                        <div className="flex items-center justify-between px-6 py-4 border-b border-rule">
                            <h2 id="client-modal-title" className="text-base font-semibold text-ink">
                                {editingClient ? 'Edit Client Organization' : 'New Client Organization'}
                            </h2>
                            <button
                                type="button"
                                onClick={() => setIsModalOpen(false)}
                                className="p-1 text-muted-ink hover:text-ink"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>
                        <form onSubmit={handleSave} className="p-6 space-y-4">
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-xs font-medium text-ink-2 mb-1">
                                        Client Name <span className="text-error">*</span>
                                    </label>
                                    <input
                                        type="text"
                                        required
                                        value={form.clientName}
                                        onChange={e => setForm({ ...form, clientName: e.target.value })}
                                        placeholder="e.g. Apex Developers LLC"
                                        className="erp-input"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-medium text-ink-2 mb-1">Legal Company Name</label>
                                    <input
                                        type="text"
                                        value={form.companyName}
                                        onChange={e => setForm({ ...form, companyName: e.target.value })}
                                        placeholder="Legal entity name"
                                        className="erp-input"
                                    />
                                </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                                <div>
                                    <label className="block text-xs font-medium text-ink-2 mb-1">Country</label>
                                    <input
                                        type="text"
                                        value={form.country}
                                        onChange={e => setForm({ ...form, country: e.target.value })}
                                        className="erp-input"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-medium text-ink-2 mb-1">Default Currency</label>
                                    <select
                                        value={form.defaultCurrency}
                                        onChange={e => setForm({ ...form, defaultCurrency: e.target.value })}
                                        className="erp-select"
                                    >
                                        {CURRENCIES.map(cur => (
                                            <option key={cur} value={cur}>
                                                {cur}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                                <div>
                                    <label className="block text-xs font-medium text-ink-2 mb-1">Status</label>
                                    <select
                                        value={form.status}
                                        onChange={e => setForm({ ...form, status: e.target.value as ClientStatus })}
                                        className="erp-select"
                                    >
                                        <option value="ACTIVE">ACTIVE</option>
                                        <option value="INACTIVE">INACTIVE</option>
                                    </select>
                                </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-xs font-medium text-ink-2 mb-1">Contact Email</label>
                                    <input
                                        type="email"
                                        value={form.email}
                                        onChange={e => setForm({ ...form, email: e.target.value })}
                                        placeholder="billing@client.com"
                                        className="erp-input"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-medium text-ink-2 mb-1">Phone</label>
                                    <input
                                        type="text"
                                        value={form.phone}
                                        onChange={e => setForm({ ...form, phone: e.target.value })}
                                        placeholder="+971-4-555-0190"
                                        className="erp-input"
                                    />
                                </div>
                            </div>

                            <div className="flex items-center justify-end gap-3 pt-3 border-t border-rule">
                                <button
                                    type="button"
                                    onClick={() => setIsModalOpen(false)}
                                    className="erp-btn erp-btn-secondary"
                                >
                                    Cancel
                                </button>
                                <button type="submit" disabled={saving} className="erp-btn erp-btn-primary">
                                    {saving ? 'Saving...' : editingClient ? 'Save Changes' : 'Create Client'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            <ConfirmDialog
                isOpen={Boolean(deleteTarget)}
                title="Delete Client Organization"
                message={`Delete "${deleteTarget?.clientName}"? Clients that already have projects must keep their project history intact.`}
                confirmLabel="Delete Client"
                confirmVariant="danger"
                onConfirm={handleConfirmDelete}
                onCancel={() => setDeleteTarget(null)}
            />
        </div>
    );
};
