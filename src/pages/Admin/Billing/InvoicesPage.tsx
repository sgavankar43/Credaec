import React, { useState, useEffect } from 'react';
import { Plus, Download } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import InvoiceKPICards from '../../../components/admin/billing/InvoiceKPICards';
import InvoiceFilters, { type InvoiceFilterState } from '../../../components/admin/billing/InvoiceFilters';
import InvoicesTable from '../../../components/admin/billing/InvoicesTable';
import { apiClient } from '../../../services/apiClient';
import { csvEscape, downloadCsv } from '../../../services/reportData';
import { useRefreshOnFocus } from '../../../hooks/useRefreshOnFocus';
import type { Client, Invoice, Project } from '../../../types/schema';
import { useToast } from '../../../hooks/useToast';
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog';

const isoLocal = (date: Date) =>
    `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

const resolveDateBounds = (filters: InvoiceFilterState): { start: string; end: string } | null => {
    const now = new Date();
    const year = now.getFullYear();
    const month = now.getMonth();
    switch (filters.dateRange) {
        case 'this_month':
            return { start: isoLocal(new Date(year, month, 1)), end: isoLocal(new Date(year, month + 1, 0)) };
        case 'last_month':
            return { start: isoLocal(new Date(year, month - 1, 1)), end: isoLocal(new Date(year, month, 0)) };
        case 'this_quarter': {
            const quarterStart = Math.floor(month / 3) * 3;
            return { start: isoLocal(new Date(year, quarterStart, 1)), end: isoLocal(new Date(year, quarterStart + 3, 0)) };
        }
        case 'this_year':
            return { start: isoLocal(new Date(year, 0, 1)), end: isoLocal(new Date(year, 11, 31)) };
        case 'custom':
            if (!filters.startDate && !filters.endDate) return null;
            return {
                start: filters.startDate || '0000-01-01',
                end: filters.endDate || '9999-12-31',
            };
        default:
            return null;
    }
};

const InvoicesPage: React.FC = () => {
    const navigate = useNavigate();
    const { success } = useToast();
    const [invoices, setInvoices] = useState<Invoice[]>([]);
    const [filteredInvoices, setFilteredInvoices] = useState<Invoice[]>([]);
    const [clients, setClients] = useState<Client[]>([]);
    const [projects, setProjects] = useState<Project[]>([]);
    const [selectedIds, setSelectedIds] = useState<string[]>([]);
    const [invoiceToDelete, setInvoiceToDelete] = useState<Invoice | null>(null);

    const [filters, setFilters] = useState<InvoiceFilterState>({
        dateRange: 'all',
        startDate: '',
        endDate: '',
        clientIds: [],
        projectIds: [],
        status: 'ALL',
        paymentStatus: 'ALL',
        currency: 'ALL',
        type: 'ALL',
        searchQuery: '',
    });

    const refreshInvoices = async () => {
        const data = await apiClient.get<Invoice[]>('/invoices');
        setInvoices(data);
    };

    useEffect(() => {
        refreshInvoices().catch(() => {});
        Promise.all([
            apiClient.get<Client[]>('/clients'),
            apiClient.get<Project[]>('/projects'),
        ]).then(([clientList, projectList]) => {
            setClients(clientList);
            setProjects(projectList);
        }).catch(() => {});
    }, []);

    useRefreshOnFocus(refreshInvoices);

    useEffect(() => {
        let result = [...invoices];

        const bounds = resolveDateBounds(filters);
        if (bounds) {
            result = result.filter(inv => !!inv.date && inv.date >= bounds.start && inv.date <= bounds.end);
        }

        if (filters.clientIds.length > 0) {
            result = result.filter(inv => filters.clientIds.includes(inv.clientId));
        }

        if (filters.projectIds.length > 0) {
            result = result.filter(inv => !!inv.projectId && filters.projectIds.includes(inv.projectId));
        }

        if (filters.status !== 'ALL') {
            result = result.filter(inv => inv.status === filters.status);
        }

        if (filters.paymentStatus !== 'ALL') {
            if (filters.paymentStatus === 'PAID') {
                result = result.filter(inv => inv.balanceAmount <= 0);
            } else if (filters.paymentStatus === 'PARTIAL') {
                result = result.filter(inv => inv.paidAmount > 0 && inv.balanceAmount > 0);
            } else {
                result = result.filter(inv => inv.paidAmount <= 0 && inv.balanceAmount > 0);
            }
        }

        if (filters.currency !== 'ALL') {
            result = result.filter(inv => inv.currency === filters.currency);
        }

        if (filters.type !== 'ALL') {
            result = result.filter(inv => inv.type === filters.type);
        }

        if (filters.searchQuery) {
            const query = filters.searchQuery.toLowerCase();
            result = result.filter(inv =>
                inv.invoiceNo.toLowerCase().includes(query) ||
                (inv.clientName || '').toLowerCase().includes(query) ||
                (inv.projectName || '').toLowerCase().includes(query)
            );
        }

        setFilteredInvoices(result);
    }, [invoices, filters]);

    const handleCreateInvoice = () => {
        navigate('/admin/billing/invoices/create');
    };

    const handleViewInvoice = (id: string) => {
        navigate(`/admin/billing/invoices/${id}`);
    };

    const handleEditInvoice = (id: string) => {
        navigate(`/admin/billing/invoices/${id}`);
    };

    const handleSendInvoice = async (id: string) => {
        await apiClient.put(`/invoices/${id}`, { status: 'SENT' });
        await refreshInvoices();
        const sent = invoices.find(i => i.id === id);
        success(`Invoice ${sent?.invoiceNo || id} marked as sent.`);
    };

    const handleMarkPayment = (id: string) => {
        navigate(`/admin/billing/invoices/${id}?tab=payments`);
    };

    const handleDeleteInvoice = (id: string) => {
        const invoice = invoices.find(i => i.id === id);
        if (invoice) setInvoiceToDelete(invoice);
    };

    const confirmDeleteInvoice = async () => {
        if (!invoiceToDelete) return;
        await apiClient.delete(`/invoices/${invoiceToDelete.id}`);
        await refreshInvoices();
        setSelectedIds(prev => prev.filter(id => id !== invoiceToDelete.id));
        success(`Invoice ${invoiceToDelete.invoiceNo} deleted.`);
        setInvoiceToDelete(null);
    };

    const handleExport = () => {
        const rows: (string | number)[][] = [
            ['Invoice No', 'Client', 'Project', 'Date', 'Due Date', 'Status', 'Currency', 'Subtotal', 'Tax', 'Total', 'Paid', 'Balance'],
            ...filteredInvoices.map(inv => [
                inv.invoiceNo,
                inv.clientName,
                inv.projectName || '',
                inv.date,
                inv.dueDate || '',
                inv.status,
                inv.currency,
                inv.subtotal,
                inv.taxAmount,
                inv.totalAmount,
                inv.paidAmount,
                inv.balanceAmount,
            ]),
        ];
        downloadCsv(
            `invoices_${new Date().toISOString().slice(0, 10)}.csv`,
            rows.map(row => row.map(csvEscape).join(',')).join('\n')
        );
        success(`Exported ${filteredInvoices.length} invoice${filteredInvoices.length === 1 ? '' : 's'}.`);
    };

    return (
        <div className="space-y-6">
            {/* Header */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                    <h1 className="text-2xl font-bold text-slate-900">Invoices & Billing</h1>
                    <p className="text-slate-500 mt-1">Manage client invoicing, track payments, and monitor revenue.</p>
                </div>
                <div className="flex items-center space-x-3">
                    <button
                        onClick={handleExport}
                        disabled={filteredInvoices.length === 0}
                        className="flex items-center px-4 py-2 bg-white border border-slate-200 text-slate-700 rounded-lg hover:bg-slate-50 shadow-sm transition-colors text-sm font-medium disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                        <Download className="h-4 w-4 mr-2" />
                        Export CSV
                    </button>
                    <button
                        onClick={handleCreateInvoice}
                        className="flex items-center px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 shadow-lg shadow-blue-200 transition-all text-sm font-medium"
                    >
                        <Plus className="h-4 w-4 mr-2" />
                        Create New Invoice
                    </button>
                </div>
            </div>

            {/* KPIs */}
            <InvoiceKPICards
                invoices={invoices}
                activeFilter={filters.status}
                onFilterStatus={(status) => setFilters(prev => ({ ...prev, status }))}
            />

            {/* Filters */}
            <InvoiceFilters
                filters={filters}
                clients={clients}
                projects={projects}
                onFilterChange={setFilters}
            />

            {/* Table */}
            <InvoicesTable
                data={filteredInvoices}
                selectedIds={selectedIds}
                onSelectionChange={setSelectedIds}
                onView={handleViewInvoice}
                onEdit={handleEditInvoice}
                onSend={handleSendInvoice}
                onMarkPayment={handleMarkPayment}
                onDelete={handleDeleteInvoice}
            />

            <ConfirmDialog
                isOpen={!!invoiceToDelete}
                title="Delete Invoice"
                message={<>Are you sure you want to delete invoice <strong>{invoiceToDelete?.invoiceNo}</strong>? This action cannot be undone.</>}
                confirmLabel="Delete"
                confirmVariant="danger"
                onConfirm={confirmDeleteInvoice}
                onCancel={() => setInvoiceToDelete(null)}
            />
        </div>
    );
};

export default InvoicesPage;
