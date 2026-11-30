import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Send, Trash2, CreditCard, Building2, Briefcase, CalendarDays } from 'lucide-react';
import { apiClient } from '../../../services/apiClient';
import { formatCurrency } from '../../../lib/currency';
import { useRefreshOnFocus } from '../../../hooks/useRefreshOnFocus';
import type { Invoice, PaymentRecord } from '../../../types/schema';
import { useToast } from '../../../hooks/useToast';
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog';
import { cn } from '../../../lib/utils';

const STATUS_STYLES: Record<Invoice['status'], string> = {
    DRAFT: 'bg-slate-100 text-slate-600 border-slate-200',
    SENT: 'bg-blue-50 text-blue-700 border-blue-200',
    PAID: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    PARTIAL: 'bg-amber-50 text-amber-700 border-amber-200',
    OVERDUE: 'bg-rose-50 text-rose-700 border-rose-200',
    CANCELLED: 'bg-slate-100 text-slate-400 border-slate-200'
};

const PAYMENT_MODES: PaymentRecord['mode'][] = ['BANK_TRANSFER', 'UPI', 'CASH', 'CHEQUE', 'ONLINE'];

const InvoiceDetailPage: React.FC = () => {
    const { id } = useParams();
    const navigate = useNavigate();
    const [searchParams] = useSearchParams();
    const { success, error } = useToast();

    const [invoice, setInvoice] = useState<Invoice | null>(null);
    const [notFound, setNotFound] = useState(false);
    const [activeTab, setActiveTab] = useState<'details' | 'payments'>(searchParams.get('tab') === 'payments' ? 'payments' : 'details');
    const [confirmDelete, setConfirmDelete] = useState(false);

    const [paymentForm, setPaymentForm] = useState({
        amount: 0,
        date: new Date().toISOString().split('T')[0],
        mode: 'BANK_TRANSFER' as PaymentRecord['mode'],
        referenceNo: '',
        notes: ''
    });

    const reload = async () => {
        if (!id) return;
        try {
            const found = await apiClient.get<Invoice>(`/invoices/${id}`);
            setInvoice(found);
            setNotFound(false);
            setPaymentForm(prev => ({ ...prev, amount: prev.amount || found.balanceAmount }));
        } catch {
            setNotFound(true);
        }
    };

    useEffect(() => {
        reload();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [id]);

    useRefreshOnFocus(reload);

    if (notFound) {
        return (
            <div className="p-8 text-center">
                <h2 className="text-xl font-semibold text-slate-900">Invoice not found</h2>
                <p className="text-sm text-slate-500 mt-2">This invoice may have been deleted.</p>
                <button
                    onClick={() => navigate('/admin/billing/invoices')}
                    className="mt-4 px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700"
                >
                    Back to Invoices
                </button>
            </div>
        );
    }

    if (!invoice) {
        return <div className="p-8 text-center text-slate-500">Loading invoice...</div>;
    }

    const items = invoice.items || [];
    const payments = invoice.payments || [];

    const handleSend = async () => {
        await apiClient.put(`/invoices/${invoice.id}`, { status: 'SENT' });
        reload();
        success(`Invoice ${invoice.invoiceNo} marked as sent.`);
    };

    const handleDelete = async () => {
        await apiClient.delete(`/invoices/${invoice.id}`);
        success(`Invoice ${invoice.invoiceNo} deleted.`);
        navigate('/admin/billing/invoices');
    };

    const handleRecordPayment = async () => {
        if (!paymentForm.amount || paymentForm.amount <= 0) {
            error('Please enter a valid payment amount.');
            return;
        }
        if (paymentForm.amount > invoice.balanceAmount) {
            error(`Payment cannot exceed the outstanding balance (${formatCurrency(invoice.balanceAmount, invoice.currency)}).`);
            return;
        }
        await apiClient.post(`/invoices/${invoice.id}/payments`, {
            amount: paymentForm.amount,
            date: paymentForm.date,
            mode: paymentForm.mode,
            referenceNo: paymentForm.referenceNo || undefined,
            notes: paymentForm.notes || undefined
        });
        setPaymentForm(prev => ({ ...prev, amount: 0, referenceNo: '', notes: '' }));
        reload();
        setActiveTab('payments');
        success(`Payment of ${formatCurrency(paymentForm.amount, invoice.currency)} recorded for ${invoice.invoiceNo}.`);
    };

    return (
        <div className="space-y-6 animate-in fade-in duration-500">
            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center space-x-4">
                    <button onClick={() => navigate('/admin/billing/invoices')} className="p-2 hover:bg-slate-100 rounded-lg text-slate-500 transition-colors">
                        <ArrowLeft className="h-5 w-5" />
                    </button>
                    <div>
                        <div className="flex items-center gap-3">
                            <h1 className="text-2xl font-bold text-slate-900">{invoice.invoiceNo}</h1>
                            <span className={cn('px-2.5 py-0.5 rounded-full text-xs font-medium border', STATUS_STYLES[invoice.status])}>
                                {invoice.status}
                            </span>
                        </div>
                        <p className="text-sm text-slate-500 mt-1">
                            {invoice.clientName || 'No client'} · {invoice.projectName || 'No project'}
                        </p>
                    </div>
                </div>
                <div className="flex items-center space-x-2">
                    {invoice.status === 'DRAFT' && (
                        <button
                            onClick={handleSend}
                            className="flex items-center px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700"
                        >
                            <Send className="h-4 w-4 mr-2" /> Send Invoice
                        </button>
                    )}
                    {invoice.status === 'DRAFT' && (
                        <button
                            onClick={() => setConfirmDelete(true)}
                            className="flex items-center px-4 py-2 border border-rose-200 text-rose-600 rounded-lg text-sm font-medium hover:bg-rose-50"
                        >
                            <Trash2 className="h-4 w-4 mr-2" /> Delete
                        </button>
                    )}
                </div>
            </div>

            {/* Info Grid */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
                    <div className="flex items-center text-xs text-slate-500 uppercase font-semibold mb-2">
                        <Building2 className="h-3.5 w-3.5 mr-1.5" /> Client
                    </div>
                    <div className="text-sm font-medium text-slate-900">{invoice.clientName || '—'}</div>
                </div>
                <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
                    <div className="flex items-center text-xs text-slate-500 uppercase font-semibold mb-2">
                        <Briefcase className="h-3.5 w-3.5 mr-1.5" /> Project
                    </div>
                    <div className="text-sm font-medium text-slate-900">{invoice.projectName || '—'}</div>
                </div>
                <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
                    <div className="flex items-center text-xs text-slate-500 uppercase font-semibold mb-2">
                        <CalendarDays className="h-3.5 w-3.5 mr-1.5" /> Dates
                    </div>
                    <div className="text-sm font-medium text-slate-900">
                        Issued {invoice.date}{invoice.dueDate ? ` · Due ${invoice.dueDate}` : ''}
                    </div>
                </div>
                <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
                    <div className="text-xs text-slate-500 uppercase font-semibold mb-2">Outstanding Balance</div>
                    <div className={cn('text-sm font-bold', invoice.balanceAmount > 0 ? 'text-amber-600' : 'text-emerald-600')}>
                        {formatCurrency(invoice.balanceAmount, invoice.currency)} <span className="text-xs font-medium text-slate-400">{invoice.currency}</span>
                    </div>
                </div>
            </div>

            {/* Tabs */}
            <div className="border-b border-slate-200">
                <nav className="-mb-px flex space-x-8">
                    {([
                        { id: 'details', label: 'Invoice Details' },
                        { id: 'payments', label: `Payments (${payments.length})` }
                    ] as const).map(tab => (
                        <button
                            key={tab.id}
                            onClick={() => setActiveTab(tab.id)}
                            className={cn(
                                'pb-3 px-1 border-b-2 font-medium text-sm transition-colors',
                                activeTab === tab.id
                                    ? 'border-blue-600 text-blue-600'
                                    : 'border-transparent text-slate-500 hover:text-slate-700 hover:border-slate-300'
                            )}
                        >
                            {tab.label}
                        </button>
                    ))}
                </nav>
            </div>

            {activeTab === 'details' && (
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                    <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
                        <table className="w-full text-sm">
                            <thead>
                                <tr className="border-b border-slate-200 bg-slate-50">
                                    <th className="text-left px-6 py-3 text-xs font-semibold text-slate-500 uppercase">Description</th>
                                    <th className="text-right px-6 py-3 text-xs font-semibold text-slate-500 uppercase">Qty</th>
                                    <th className="text-right px-6 py-3 text-xs font-semibold text-slate-500 uppercase">Unit Price</th>
                                    <th className="text-right px-6 py-3 text-xs font-semibold text-slate-500 uppercase">Amount</th>
                                </tr>
                            </thead>
                            <tbody>
                                {items.map(item => (
                                    <tr key={item.id} className="border-b border-slate-100">
                                        <td className="px-6 py-4 text-slate-900">{item.description || '—'}</td>
                                        <td className="px-6 py-4 text-right text-slate-500">{item.quantity}</td>
                                        <td className="px-6 py-4 text-right text-slate-500">{formatCurrency(item.unitPrice, invoice.currency)}</td>
                                        <td className="px-6 py-4 text-right font-medium text-slate-900">{formatCurrency(item.amount, invoice.currency)}</td>
                                    </tr>
                                ))}
                                {items.length === 0 && (
                                    <tr>
                                        <td colSpan={4} className="px-6 py-8 text-center text-slate-400">
                                            No line items. This invoice was saved with a lump-sum total.
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                        {invoice.notes && (
                            <div className="px-6 py-4 bg-slate-50 border-t border-slate-100">
                                <div className="text-xs font-semibold text-slate-500 uppercase mb-1">Notes</div>
                                <p className="text-sm text-slate-600">{invoice.notes}</p>
                            </div>
                        )}
                    </div>

                    <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 space-y-3">
                        <div className="flex justify-between text-sm text-slate-600">
                            <span>Subtotal</span>
                            <span>{formatCurrency(invoice.subtotal, invoice.currency)}</span>
                        </div>
                        <div className="flex justify-between text-sm text-slate-600">
                            <span>Tax</span>
                            <span>{formatCurrency(invoice.taxAmount, invoice.currency)}</span>
                        </div>
                        {!!invoice.discount && (
                            <div className="flex justify-between text-sm text-slate-600">
                                <span>Discount</span>
                                <span>-{formatCurrency(invoice.discount, invoice.currency)}</span>
                            </div>
                        )}
                        <div className="flex justify-between text-sm text-slate-600">
                            <span>Total</span>
                            <span className="font-semibold text-slate-900">{formatCurrency(invoice.totalAmount, invoice.currency)}</span>
                        </div>
                        <div className="h-px bg-slate-200 my-2" />
                        <div className="flex justify-between text-sm text-slate-600">
                            <span>Paid</span>
                            <span className="text-emerald-600">{formatCurrency(invoice.paidAmount, invoice.currency)}</span>
                        </div>
                        <div className="flex justify-between text-sm">
                            <span className="text-slate-600">Balance Due</span>
                            <span className={cn('font-bold', invoice.balanceAmount > 0 ? 'text-amber-600' : 'text-emerald-600')}>
                                {formatCurrency(invoice.balanceAmount, invoice.currency)}
                            </span>
                        </div>
                    </div>
                </div>
            )}

            {activeTab === 'payments' && (
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                    <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
                        <table className="w-full text-sm">
                            <thead>
                                <tr className="border-b border-slate-200 bg-slate-50">
                                    <th className="text-left px-6 py-3 text-xs font-semibold text-slate-500 uppercase">Date</th>
                                    <th className="text-left px-6 py-3 text-xs font-semibold text-slate-500 uppercase">Mode</th>
                                    <th className="text-left px-6 py-3 text-xs font-semibold text-slate-500 uppercase">Reference</th>
                                    <th className="text-right px-6 py-3 text-xs font-semibold text-slate-500 uppercase">Amount</th>
                                </tr>
                            </thead>
                            <tbody>
                                {payments.map(p => (
                                    <tr key={p.id} className="border-b border-slate-100">
                                        <td className="px-6 py-4 text-slate-900">{p.date || '—'}</td>
                                        <td className="px-6 py-4 text-slate-500">{p.mode.replace('_', ' ')}</td>
                                        <td className="px-6 py-4 text-slate-500">{p.referenceNo || '—'}</td>
                                        <td className="px-6 py-4 text-right font-medium text-emerald-600">{formatCurrency(p.amount, invoice.currency)}</td>
                                    </tr>
                                ))}
                                {payments.length === 0 && (
                                    <tr>
                                        <td colSpan={4} className="px-6 py-8 text-center text-slate-400">No payments recorded yet.</td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>

                    {invoice.status !== 'DRAFT' && invoice.status !== 'PAID' && invoice.status !== 'CANCELLED' && (
                        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 space-y-4">
                            <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wide flex items-center">
                                <CreditCard className="h-4 w-4 mr-2" /> Record Payment
                            </h3>
                            <div>
                                <label className="block text-xs font-medium text-slate-500 mb-1">
                                    Amount (Balance: {formatCurrency(invoice.balanceAmount, invoice.currency)})
                                </label>
                                <input
                                    type="number"
                                    min={0}
                                    step="0.01"
                                    value={paymentForm.amount}
                                    onChange={(e) => setPaymentForm({ ...paymentForm, amount: Number(e.target.value) })}
                                    className="w-full border border-slate-200 rounded-lg p-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                                />
                            </div>
                            <div>
                                <label className="block text-xs font-medium text-slate-500 mb-1">Date</label>
                                <input
                                    type="date"
                                    value={paymentForm.date}
                                    onChange={(e) => setPaymentForm({ ...paymentForm, date: e.target.value })}
                                    className="w-full border border-slate-200 rounded-lg p-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                                />
                            </div>
                            <div>
                                <label className="block text-xs font-medium text-slate-500 mb-1">Mode</label>
                                <select
                                    value={paymentForm.mode}
                                    onChange={(e) => setPaymentForm({ ...paymentForm, mode: e.target.value as PaymentRecord['mode'] })}
                                    className="w-full border border-slate-200 rounded-lg p-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                                >
                                    {PAYMENT_MODES.map(m => <option key={m} value={m}>{m.replace('_', ' ')}</option>)}
                                </select>
                            </div>
                            <div>
                                <label className="block text-xs font-medium text-slate-500 mb-1">Reference No</label>
                                <input
                                    type="text"
                                    value={paymentForm.referenceNo}
                                    onChange={(e) => setPaymentForm({ ...paymentForm, referenceNo: e.target.value })}
                                    placeholder="Optional"
                                    className="w-full border border-slate-200 rounded-lg p-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                                />
                            </div>
                            <button
                                onClick={handleRecordPayment}
                                className="w-full px-4 py-2.5 bg-emerald-600 text-white rounded-lg text-sm font-medium hover:bg-emerald-700"
                            >
                                Record Payment
                            </button>
                        </div>
                    )}
                </div>
            )}

            <ConfirmDialog
                isOpen={confirmDelete}
                title="Delete Invoice"
                message={<>Are you sure you want to delete invoice <strong>{invoice.invoiceNo}</strong>? This action cannot be undone.</>}
                confirmLabel="Delete"
                confirmVariant="danger"
                onConfirm={handleDelete}
                onCancel={() => setConfirmDelete(false)}
            />
        </div>
    );
};

export default InvoiceDetailPage;
