import React, { useState, useEffect } from 'react';
import { ArrowLeft, Save, Plus, Trash2, Building2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { apiClient } from '../../../services/apiClient';
import { settingsService, DEFAULT_SETTINGS } from '../../../services/settingsService';
import { formatCurrency } from '../../../lib/currency';
import { useToast } from '../../../hooks/useToast';
import type { Client, Project, Invoice, InvoiceItem } from '../../../types/schema';

const CreateInvoicePage: React.FC = () => {
    const navigate = useNavigate();
    const { error, success } = useToast();
    const [clients, setClients] = useState<Client[]>([]);
    const [projects, setProjects] = useState<Project[]>([]);
    const [selectedClient, setSelectedClient] = useState<Client | undefined>(undefined);

    const appSettings = DEFAULT_SETTINGS;

    const [formData, setFormData] = useState({
        // Invoice Meta
        invoiceNo: '',
        invoiceDate: new Date().toISOString().split('T')[0],
        dueDate: '',
        paymentTerms: appSettings.billing.defaultPaymentTerms,
        status: 'DRAFT',

        // Sender Info (Editable defaults from Settings)
        senderName: appSettings.company.name,
        senderAddress: appSettings.company.address,
        senderCityState: `${appSettings.company.city}, ${appSettings.company.state}`,
        senderEmail: appSettings.company.email || '',

        // Client/Project
        clientId: '',
        projectId: '',
        currency: 'INR' as Invoice['currency'],

        // Financials
        items: [] as InvoiceItem[],
        notes: appSettings.billing.invoiceNotesTemplate,
        terms: 'Payment is due within 15 days.',
        taxRate: appSettings.billing.defaultTaxPercentage,
        discount: 0
    });

    useEffect(() => {
        Promise.all([
            apiClient.get<Client[]>('/clients'),
            apiClient.get<Project[]>('/projects'),
            settingsService.getSettings(),
            apiClient.get<{ invoiceNo: string }>('/invoices/next-number').catch(() => ({ invoiceNo: '' })),
        ]).then(([c, p, s, next]) => {
            setClients(c);
            setProjects(p);
            setFormData(prev => ({
                ...prev,
                invoiceNo: next.invoiceNo || `${s.billing.invoicePrefix}${new Date().getFullYear()}-0001`,
                paymentTerms: s.billing.defaultPaymentTerms,
                senderName: s.company.name,
                senderAddress: s.company.address,
                senderCityState: `${s.company.city}, ${s.company.state}`,
                senderEmail: s.company.email || '',
                notes: s.billing.invoiceNotesTemplate,
                taxRate: s.billing.defaultTaxPercentage,
            }));
        }).catch(() => {});
    }, []);

    const handleClientChange = (clientId: string) => {
        const client = clients.find(c => c.id === clientId);
        setSelectedClient(client);
        setFormData(prev => ({
            ...prev,
            clientId,
            projectId: '',
            currency: client?.currency === 'USD' ? 'USD' : 'INR',
        }));
    };

    const clientProjects = projects.filter(p => p.clientId === formData.clientId);

    const addItem = () => {
        setFormData(prev => ({
            ...prev,
            items: [
                ...prev.items,
                { id: `temp-${Date.now()}`, description: '', quantity: 0, unitPrice: 0, amount: 0 }
            ]
        }));
    };

    const handleProjectChange = (projectId: string) => {
        setFormData(prev => ({ ...prev, projectId }));
    };

    const updateItem = (id: string, field: 'description' | 'quantity' | 'unitPrice', value: string | number) => {
        setFormData(prev => ({
            ...prev,
            items: prev.items.map(item => {
                if (item.id === id) {
                    const updates = { [field]: value };
                    // Recalculate amount if hours/rate changes
                    const quantity = field === 'quantity' ? Number(value) : item.quantity;
                    const unitPrice = field === 'unitPrice' ? Number(value) : item.unitPrice;
                    const amount = quantity * unitPrice;
                    return { ...item, ...updates, amount };
                }
                return item;
            })
        }));
    };

    const removeItem = (id: string) => {
        setFormData(prev => ({
            ...prev,
            items: prev.items.filter(i => i.id !== id)
        }));
    };

    const calculateSubtotal = () => formData.items.reduce((sum, item) => sum + item.amount, 0);
    const calculateTax = () => calculateSubtotal() * (formData.taxRate / 100);
    const calculateTotal = () => calculateSubtotal() + calculateTax() - formData.discount;

    const handleSave = async (status: 'DRAFT' | 'SENT') => {
        if (!formData.clientId || !formData.invoiceDate) {
            error('Please select a client and date');
            return;
        }

        const subtotal = calculateSubtotal();
        if (subtotal <= 0) {
            error('Add at least one line item with an amount before saving the invoice.');
            return;
        }

        const project = projects.find(p => p.id === formData.projectId);
        const taxAmount = calculateTax();
        const total = calculateTotal();

        const termsDays: Record<string, number> = { NET7: 7, NET15: 15, NET30: 30 };
        const dueDate = formData.dueDate || (() => {
            const d = new Date(formData.invoiceDate);
            d.setDate(d.getDate() + (termsDays[formData.paymentTerms] ?? 30));
            return d.toISOString().split('T')[0];
        })();

        const invoiceItems: InvoiceItem[] = formData.items.map(item => ({
            id: item.id,
            description: item.description,
            quantity: item.quantity,
            unitPrice: item.unitPrice,
            amount: item.amount
        }));

        const newInvoice: Partial<Invoice> & { amount: number; items: InvoiceItem[] } = {
            ...formData,
            date: formData.invoiceDate,
            dueDate,
            status,
            clientId: formData.clientId,
            clientName: selectedClient?.companyName || selectedClient?.name || '',
            projectId: formData.projectId,
            projectName: project?.name || '',
            currency: formData.currency,
            type: 'FIXED',
            amount: total,
            subtotal,
            taxAmount,
            discount: formData.discount,
            totalAmount: total,
            items: invoiceItems
        };

        await apiClient.post<Invoice>('/invoices', newInvoice);
        success(`Invoice ${newInvoice.invoiceNo} saved as ${status.toLowerCase()}.`);
        navigate('/admin/billing/invoices');
    };

    return (
        <div className="max-w-5xl mx-auto p-8 animate-in fade-in duration-500 pb-24">
            {/* Top Navigation */}
            <div className="flex items-center justify-between mb-8">
                <div className="flex items-center space-x-4">
                    <button onClick={() => navigate('/admin/billing/invoices')} className="p-2 hover:bg-slate-200 rounded-full transition-colors text-slate-500">
                        <ArrowLeft className="h-5 w-5" />
                    </button>
                    <div>
                        <h1 className="text-2xl font-bold text-slate-900">New Invoice</h1>
                        <p className="text-slate-500 text-sm">Create and send a new invoice</p>
                    </div>
                </div>
                <div className="flex space-x-3">
                    <button onClick={() => handleSave('DRAFT')} className="px-4 py-2 bg-white border border-slate-300 text-slate-700 font-medium rounded-lg hover:bg-slate-50 text-sm">
                        Save as Draft
                    </button>
                    <button
                        onClick={() => handleSave('SENT')}
                        className="px-6 py-2 bg-blue-600 text-white font-medium rounded-lg hover:bg-blue-700 shadow-lg shadow-blue-200 text-sm flex items-center"
                    >
                        <Save className="h-4 w-4 mr-2" />
                        Save & Send
                    </button>
                </div>
            </div>

            {/* Main Document Container */}
            <div className="bg-white rounded-none shadow-xl border border-slate-200 min-h-[800px] relative">
                {/* Decorative Top Border */}
                <div className="h-2 bg-gradient-to-r from-blue-500 to-indigo-600 w-full"></div>

                <div className="p-12">

                    {/* Header Section */}
                    <div className="flex justify-between items-start mb-12">
                        {/* Company Info - Now Editable */}
                        <div className="w-1/2">
                            <div className="flex items-center space-x-2 mb-4 group">
                                <div className="h-10 w-10 bg-blue-600 rounded-lg flex items-center justify-center text-white font-bold text-xl shrink-0">
                                    {formData.senderName.charAt(0)}
                                </div>
                                <input
                                    type="text"
                                    className="text-xl font-bold text-slate-900 tracking-tight bg-transparent border-none hover:bg-slate-50 focus:bg-slate-50 rounded px-2 w-full transition-colors"
                                    value={formData.senderName}
                                    onChange={(e) => setFormData({ ...formData, senderName: e.target.value })}
                                    placeholder="Company Name"
                                />
                            </div>
                            <div className="text-sm text-slate-500 space-y-1">
                                <input
                                    type="text"
                                    className="block w-full bg-transparent border-none p-0 text-slate-500 hover:text-slate-700 focus:ring-0 placeholder:text-slate-300"
                                    value={formData.senderAddress}
                                    onChange={(e) => setFormData({ ...formData, senderAddress: e.target.value })}
                                    placeholder="Street Address"
                                />
                                <input
                                    type="text"
                                    className="block w-full bg-transparent border-none p-0 text-slate-500 hover:text-slate-700 focus:ring-0 placeholder:text-slate-300"
                                    value={formData.senderCityState}
                                    onChange={(e) => setFormData({ ...formData, senderCityState: e.target.value })}
                                    placeholder="City, State Zip"
                                />
                                <input
                                    type="email"
                                    className="block w-full bg-transparent border-none p-0 text-slate-500 hover:text-slate-700 focus:ring-0 placeholder:text-slate-300"
                                    value={formData.senderEmail}
                                    onChange={(e) => setFormData({ ...formData, senderEmail: e.target.value })}
                                    placeholder="Email Address"
                                />
                            </div>
                        </div>

                        {/* Invoice Meta */}
                        <div className="text-right">
                            <h2 className="text-4xl font-light text-slate-900 mb-2">INVOICE</h2>
                            <div className="flex items-center justify-end text-slate-500 mb-1">
                                <span className="mr-4 font-medium">Invoice #</span>
                                <input
                                    type="text"
                                    value={formData.invoiceNo}
                                    onChange={(e) => setFormData({ ...formData, invoiceNo: e.target.value })}
                                    className="text-right font-mono text-slate-900 bg-slate-50 border-none rounded focus:ring-1 focus:ring-blue-500 w-32 px-2 py-1"
                                />
                            </div>
                            <div className="flex items-center justify-end text-slate-500">
                                <span className="mr-4 font-medium">Date</span>
                                <input
                                    type="date"
                                    value={formData.invoiceDate}
                                    onChange={(e) => setFormData({ ...formData, invoiceDate: e.target.value })}
                                    className="text-right font-mono text-slate-900 bg-white border-b border-slate-200 focus:outline-none focus:border-blue-500 w-32 py-1"
                                />
                            </div>
                        </div>
                    </div>

                    {/* Bill To & Details Grid */}
                    <div className="grid grid-cols-12 gap-12 mb-12">
                        <div className="col-span-12 md:col-span-5">
                            <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-3">Bill To</h3>
                            <select
                                className="w-full p-3 bg-slate-50 border border-slate-200 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent mb-4"
                                value={formData.clientId}
                                onChange={(e) => handleClientChange(e.target.value)}
                            >
                                <option value="">Select Client...</option>
                                {clients.map(c => <option key={c.id} value={c.id}>{c.companyName || c.name}</option>)}
                            </select>

                            {selectedClient && (
                                <div className="p-4 border border-slate-100 rounded-lg bg-white shadow-sm space-y-2 animate-in fade-in slide-in-from-top-2">
                                    <h4 className="font-semibold text-slate-900">{selectedClient.companyName || selectedClient.name}</h4>
                                    {selectedClient.email && (
                                        <div className="flex items-center text-sm text-slate-500">
                                            <Building2 className="h-4 w-4 mr-2 text-slate-400" />
                                            <span>{selectedClient.email}</span>
                                        </div>
                                    )}
                                    {selectedClient.phone && (
                                        <div className="text-sm text-slate-500">{selectedClient.phone}</div>
                                    )}
                                </div>
                            )}
                        </div>

                        <div className="col-span-12 md:col-span-7">
                            <div className="grid grid-cols-2 gap-6">
                                <div>
                                    <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">Project</h3>
                                    <select
                                        className="w-full p-2 bg-white border-b border-slate-200 focus:outline-none focus:border-blue-500"
                                        value={formData.projectId}
                                        onChange={(e) => handleProjectChange(e.target.value)}
                                        disabled={!formData.clientId}
                                    >
                                        <option value="">Select Project Reference...</option>
                                        {clientProjects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                                    </select>
                                </div>
                                <div>
                                    <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">Payment Terms</h3>
                                    <select
                                        className="w-full p-2 bg-white border-b border-slate-200 text-slate-700 focus:outline-none focus:border-blue-500"
                                        value={formData.paymentTerms}
                                        onChange={(e) => setFormData(prev => ({ ...prev, paymentTerms: e.target.value as 'NET7' | 'NET15' | 'NET30' }))}
                                    >
                                        <option value="NET7">Net 7</option>
                                        <option value="NET15">Net 15</option>
                                        <option value="NET30">Net 30</option>
                                    </select>
                                </div>
                                <div>
                                    <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">Due Date</h3>
                                    <input
                                        type="date"
                                        value={formData.dueDate}
                                        onChange={(e) => setFormData({ ...formData, dueDate: e.target.value })}
                                        className="w-full p-2 bg-white border-b border-slate-200 focus:outline-none focus:border-blue-500"
                                    />
                                </div>
                                <div>
                                    <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">Currency</h3>
                                    <select
                                        className="w-full p-2 bg-white border-b border-slate-200 text-slate-700 focus:outline-none focus:border-blue-500"
                                        value={formData.currency}
                                        onChange={(e) => setFormData(prev => ({ ...prev, currency: e.target.value as Invoice['currency'] }))}
                                    >
                                        <option value="INR">INR (₹)</option>
                                        <option value="USD">USD ($)</option>
                                    </select>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Line Items Table */}
                    <div className="mb-12">
                        <table className="w-full">
                            <thead>
                                <tr className="border-b-2 border-slate-900">
                                    <th className="text-left py-3 text-sm font-bold text-slate-900 uppercase">Description</th>
                                    <th className="text-right py-3 text-sm font-bold text-slate-900 uppercase w-24">Quantity</th>
                                    <th className="text-right py-3 text-sm font-bold text-slate-900 uppercase w-32">Unit Price</th>
                                    <th className="text-right py-3 text-sm font-bold text-slate-900 uppercase w-32">Amount</th>
                                    <th className="w-10"></th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                                {formData.items.map((item) => (
                                    <tr key={item.id} className="group hover:bg-slate-50 transition-colors">
                                        <td className="py-3">
                                            <input
                                                type="text"
                                                placeholder="Item description..."
                                                className="w-full bg-transparent border-none focus:ring-0 p-0 text-slate-700 placeholder:text-slate-300"
                                                value={item.description}
                                                onChange={(e) => updateItem(item.id, 'description', e.target.value)}
                                            />
                                        </td>
                                        <td className="py-3 text-right">
                                            <input
                                                type="number"
                                                className="w-full bg-transparent border-none focus:ring-0 p-0 text-right text-slate-700"
                                                value={item.quantity}
                                                onChange={(e) => updateItem(item.id, 'quantity', Number(e.target.value))}
                                            />
                                        </td>
                                        <td className="py-3 text-right">
                                            <input
                                                type="number"
                                                className="w-full bg-transparent border-none focus:ring-0 p-0 text-right text-slate-700"
                                                value={item.unitPrice}
                                                onChange={(e) => updateItem(item.id, 'unitPrice', Number(e.target.value))}
                                            />
                                        </td>
                                        <td className="py-3 text-right font-medium text-slate-900">
                                            {formatCurrency(item.amount, formData.currency)}
                                        </td>
                                        <td className="py-3 text-center">
                                            <button onClick={() => removeItem(item.id)} className="text-slate-300 hover:text-red-500 opacity-0 group-hover:opacity-100 transition-opacity">
                                                <Trash2 className="h-4 w-4" />
                                            </button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>

                        <div className="mt-4">
                            <button
                                onClick={addItem}
                                className="flex items-center text-sm font-medium text-blue-600 hover:text-blue-800 transition-colors"
                            >
                                <Plus className="h-4 w-4 mr-1" /> Add Line Item
                            </button>
                        </div>
                    </div>

                    {/* Footer / Results */}
                    <div className="flex flex-col md:flex-row justify-between gap-12">
                        {/* Notes Section */}
                        <div className="flex-1 space-y-6">
                            <div>
                                <label className="block text-sm font-medium text-slate-700 mb-1">Notes</label>
                                <textarea
                                    className="w-full rounded-lg border-slate-200 bg-slate-50 p-3 text-sm focus:ring-blue-500 focus:bg-white transition-all"
                                    rows={3}
                                    placeholder="Thank you for your business..."
                                    value={formData.notes}
                                    onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                                />
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-slate-700 mb-1">Terms & Conditions</label>
                                <textarea
                                    className="w-full rounded-lg border-slate-200 bg-slate-50 p-3 text-sm focus:ring-blue-500 focus:bg-white transition-all"
                                    rows={2}
                                    value={formData.terms}
                                    onChange={(e) => setFormData({ ...formData, terms: e.target.value })}
                                />
                            </div>
                        </div>

                        {/* Summary Section */}
                        <div className="w-full md:w-80 space-y-3">
                            <div className="flex justify-between text-slate-600">
                                <span>Subtotal</span>
                                <span>{formatCurrency(calculateSubtotal(), formData.currency)}</span>
                            </div>
                            <div className="flex justify-between text-slate-600 items-center">
                                <span>Tax Rate (%)</span>
                                <input
                                    type="number"
                                    className="w-16 text-right rounded border-slate-200 text-xs py-1"
                                    value={formData.taxRate}
                                    onChange={(e) => setFormData({ ...formData, taxRate: Number(e.target.value) })}
                                />
                            </div>
                            <div className="flex justify-between text-slate-600">
                                <span>Tax Amount</span>
                                <span>{formatCurrency(calculateTax(), formData.currency)}</span>
                            </div>
                            <div className="flex justify-between text-slate-600 items-center">
                                <span>Discount</span>
                                <input
                                    type="number"
                                    className="w-20 text-right rounded border-slate-200 text-xs py-1"
                                    value={formData.discount}
                                    onChange={(e) => setFormData({ ...formData, discount: Number(e.target.value) })}
                                />
                            </div>
                            <div className="h-px bg-slate-200 my-2"></div>
                            <div className="flex justify-between text-xl font-bold text-slate-900">
                                <span>Total</span>
                                <span>{formatCurrency(calculateTotal(), formData.currency)}</span>
                            </div>
                        </div>
                    </div>

                </div>
            </div>
        </div>
    );
};

export default CreateInvoicePage;
