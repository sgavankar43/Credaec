import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { ArrowLeft, Building2, Mail, Phone, Globe, FileText, Briefcase, Receipt, Users, FolderOpen, Save, X } from 'lucide-react';
import { cn } from '../../lib/utils';
import { apiClient } from '../../services/apiClient';
import { durationToSeconds } from '../../lib/duration';
import type { Client, Project, ProjectStatus, TimeEntry, User, Invoice } from '../../types/schema';

const PROJECT_STATUS_STYLES: Record<ProjectStatus, string> = {
    PLANNED: 'bg-slate-100 text-slate-600',
    ACTIVE: 'bg-emerald-50 text-emerald-700',
    ON_HOLD: 'bg-amber-50 text-amber-700',
    COMPLETED: 'bg-blue-50 text-blue-700',
    CANCELLED: 'bg-rose-50 text-rose-700'
};

const INVOICE_STATUS_STYLES: Record<Invoice['status'], string> = {
    DRAFT: 'bg-slate-100 text-slate-600',
    SENT: 'bg-blue-50 text-blue-700',
    PAID: 'bg-emerald-50 text-emerald-700',
    PARTIAL: 'bg-amber-50 text-amber-700',
    OVERDUE: 'bg-rose-50 text-rose-700',
    CANCELLED: 'bg-slate-100 text-slate-400'
};

const CURRENCY_SYMBOLS: Record<string, string> = { USD: '$', INR: '₹', EUR: '€', GBP: '£' };
const currencySymbol = (currency: string): string => CURRENCY_SYMBOLS[currency] || '$';
const formatCompact = (value: number): string => value >= 1000 ? `${(value / 1000).toFixed(1)}k` : `${value}`;

const ClientDetail: React.FC = () => {
    const { id } = useParams();
    const navigate = useNavigate();
    const [activeTab, setActiveTab] = useState('overview');
    const [client, setClient] = useState<Client | null>(null);
    const [isEditing, setIsEditing] = useState(false);
    const [formData, setFormData] = useState<Partial<Client>>({});
    const [clientProjects, setClientProjects] = useState<Project[]>([]);
    const [entries, setEntries] = useState<TimeEntry[]>([]);
    const [users, setUsers] = useState<User[]>([]);
    const [invoices, setInvoices] = useState<Invoice[]>([]);

    useEffect(() => {
        if (id) {
            apiClient.get<Client>(`/clients/${id}`).then(found => {
                if (found) {
                    setClient(found);
                    setFormData(found);
                } else {
                    navigate('/admin/clients', { replace: true });
                }
            }).catch(() => navigate('/admin/clients', { replace: true }));
        }
        apiClient.get<Project[]>('/projects').then(projs => {
            setClientProjects(projs.filter(p => p.clientId === id));
        }).catch(() => {});
        apiClient.get<TimeEntry[]>('/entries').then(setEntries).catch(() => {});
        apiClient.get<User[]>('/users').then(setUsers).catch(() => {});
        apiClient.get<Invoice[]>('/invoices').then(setInvoices).catch(() => {});
    }, [id, navigate]);

    const handleSave = async () => {
        if (client && client.id) {
            const updated = await apiClient.put<Client>(`/clients/${client.id}`, formData);
            if (updated) {
                setClient(updated);
                setIsEditing(false);
            }
        }
    };

    if (!client) return <div className="p-8 text-center">Loading client details...</div>;

    const clientInvoices = invoices.filter(inv => inv.clientId === id);
    const openInvoices = clientInvoices.filter(inv => inv.status !== 'PAID' && inv.status !== 'CANCELLED');

    const totalHoursLogged = clientProjects.reduce((sum, p) => sum + (p.usedHours ?? 0), 0);
    const totalBillable = clientProjects.reduce((sum, p) => {
        if (p.billingMode === 'FIXED_FEE') return sum + (p.budgetAmount || 0);
        return sum + (p.billableHours ?? 0) * (p.globalRate || 0);
    }, 0);

    const hoursByUser = new Map<string, number>();
    entries.forEach(entry => {
        if (clientProjects.some(p => p.id === entry.projectId)) {
            hoursByUser.set(entry.userId, (hoursByUser.get(entry.userId) || 0) + durationToSeconds(entry));
        }
    });
    const topEmployees = Array.from(hoursByUser.entries())
        .map(([userId, seconds]) => {
            const user = users.find(u => u.id === userId);
            return user ? { user, hours: Math.round((seconds / 3600) * 100) / 100 } : null;
        })
        .filter((e): e is { user: User; hours: number } => e !== null)
        .sort((a, b) => b.hours - a.hours)
        .slice(0, 3);

    const teamRows = clientProjects.flatMap(p =>
        p.teamMembers.map(m => {
            const user = users.find(u => u.id === m.userId);
            return { member: m, projectName: p.name, projectCurrency: p.currency, user };
        })
    );

    const clientSymbol = currencySymbol(client.currency);

    const tabs = [
        { id: 'overview', label: 'Overview', icon: FileText },
        { id: 'projects', label: 'Projects', icon: Briefcase },
        { id: 'contacts', label: 'Contacts', icon: Users },
        { id: 'billing', label: 'Billing Info', icon: Receipt },
        { id: 'documents', label: 'Documents', icon: FolderOpen },
    ];

    return (
        <div className="space-y-6 animate-in fade-in duration-500">
            {/* Header */}
            <div className="flex items-center space-x-4 mb-2">
                <button onClick={() => navigate('/admin/clients')} className="p-2 hover:bg-slate-100 rounded-lg text-slate-500 transition-colors">
                    <ArrowLeft className="h-5 w-5" />
                </button>
                <div className="flex-1">
                    {isEditing ? (
                        <input
                            type="text"
                            className="text-2xl font-bold text-slate-900 border-b border-slate-300 focus:outline-none focus:border-blue-500 bg-transparent w-full"
                            value={formData.name || ''}
                            onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                        />
                    ) : (
                        <h1 className="text-2xl font-bold text-slate-900">{client.name}</h1>
                    )}

                    <div className="flex items-center text-sm text-slate-500 space-x-4 mt-1">
                        <span className="flex items-center">
                            <Building2 className="h-3 w-3 mr-1" />
                            {isEditing ? (
                                <input
                                    className="border-b border-slate-300 focus:outline-none focus:border-blue-500 bg-transparent"
                                    value={formData.companyName || ''}
                                    onChange={(e) => setFormData({ ...formData, companyName: e.target.value })}
                                />
                            ) : client.companyName}
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-xs font-medium border border-emerald-100">{client.status}</span>
                    </div>
                </div>
                <div className="flex space-x-2">
                    {isEditing ? (
                        <>
                            <button
                                onClick={() => setIsEditing(false)}
                                className="px-4 py-2 border border-slate-200 rounded-lg text-sm font-medium hover:bg-slate-50 flex items-center"
                            >
                                <X className="h-4 w-4 mr-2" /> Cancel
                            </button>
                            <button
                                onClick={handleSave}
                                className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 flex items-center"
                            >
                                <Save className="h-4 w-4 mr-2" /> Save Changes
                            </button>
                        </>
                    ) : (
                        <button
                            onClick={() => setIsEditing(true)}
                            className="px-4 py-2 border border-slate-200 rounded-lg text-sm font-medium hover:bg-slate-50"
                        >
                            Edit Client
                        </button>
                    )}
                </div>
            </div>

            {/* Tabs */}
            <div className="border-b border-slate-200">
                <nav className="-mb-px flex space-x-8" aria-label="Tabs">
                    {tabs.map((tab) => {
                        const Icon = tab.icon;
                        return (
                            <button
                                key={tab.id}
                                onClick={() => setActiveTab(tab.id)}
                                className={cn(
                                    activeTab === tab.id
                                        ? 'border-blue-500 text-blue-600'
                                        : 'border-transparent text-slate-500 hover:text-slate-700 hover:border-slate-300',
                                    'group inline-flex items-center py-4 px-1 border-b-2 font-medium text-sm transition-colors'
                                )}
                            >
                                <Icon className={cn("h-4 w-4 mr-2", activeTab === tab.id ? "text-blue-500" : "text-slate-400 group-hover:text-slate-500")} />
                                {tab.label}
                            </button>
                        )
                    })}
                </nav>
            </div>

            {/* Overview Tab Content */}
            {activeTab === 'overview' && (
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                    {/* Left Column */}
                    <div className="lg:col-span-2 space-y-6">
                        {/* KPI Row - Client Dashboard */}
                        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                            <div className="bg-white p-4 rounded-xl border border-slate-100 shadow-sm">
                                <div className="text-xs text-slate-500 uppercase font-semibold mb-1">Total Projects</div>
                                <div className="text-2xl font-bold text-slate-900">{clientProjects.length}</div>
                            </div>
                            <div className="bg-white p-4 rounded-xl border border-slate-100 shadow-sm">
                                <div className="text-xs text-slate-500 uppercase font-semibold mb-1">Total Billable</div>
                                <div className="text-2xl font-bold text-slate-900">{clientSymbol}{formatCompact(totalBillable)}</div>
                            </div>
                            <div className="bg-white p-4 rounded-xl border border-slate-100 shadow-sm">
                                <div className="text-xs text-slate-500 uppercase font-semibold mb-1">Hours Logged</div>
                                <div className="text-2xl font-bold text-slate-900">{totalHoursLogged.toFixed(2)}h</div>
                            </div>
                            <div className="bg-white p-4 rounded-xl border border-slate-100 shadow-sm">
                                <div className="text-xs text-slate-500 uppercase font-semibold mb-1">Pending Invoices</div>
                                <div className={cn("text-2xl font-bold", openInvoices.length > 0 ? "text-amber-600" : "text-slate-900")}>{openInvoices.length}</div>
                            </div>
                        </div>

                        {/* Client Notes / Address */}
                        <div className="bg-white rounded-xl border border-slate-100 shadow-sm p-6">
                            <h3 className="text-lg font-semibold mb-4 text-slate-800">Contact & Address</h3>
                            <div className="space-y-4">
                                <div>
                                    <label className="block text-xs font-medium text-slate-500 mb-1">Email</label>
                                    {isEditing ? (
                                        <input
                                            className="w-full border border-slate-200 rounded-md p-2 text-sm"
                                            value={formData.email || ''}
                                            onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                                        />
                                    ) : (
                                        <div className="text-sm text-slate-900 flex items-center">
                                            <Mail className="h-4 w-4 mr-2 text-slate-400" /> {client.email || 'N/A'}
                                        </div>
                                    )}
                                </div>
                                <div>
                                    <label className="block text-xs font-medium text-slate-500 mb-1">Phone</label>
                                    {isEditing ? (
                                        <input
                                            className="w-full border border-slate-200 rounded-md p-2 text-sm"
                                            value={formData.phone || ''}
                                            onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                                        />
                                    ) : (
                                        <div className="text-sm text-slate-900 flex items-center">
                                            <Phone className="h-4 w-4 mr-2 text-slate-400" /> {client.phone || 'N/A'}
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>

                        {/* Top Employees Worked */}
                        <div className="bg-white rounded-xl border border-slate-100 shadow-sm p-6">
                            <h3 className="text-lg font-semibold mb-4 text-slate-800">Top Employees</h3>
                            <div className="space-y-4">
                                {topEmployees.length === 0 && (
                                    <p className="text-sm text-slate-500">No time logged against this client's projects yet.</p>
                                )}
                                {topEmployees.map(emp => (
                                    <div key={emp.user.id} className="flex items-center justify-between">
                                        <div className="flex items-center">
                                            <div className="h-9 w-9 rounded-full bg-slate-100 text-slate-600 flex items-center justify-center text-xs font-bold mr-3">
                                                {emp.user.avatarInitials}
                                            </div>
                                            <div>
                                                <div className="text-sm font-medium text-slate-900">{emp.user.name}</div>
                                                <div className="text-xs text-slate-500">{emp.user.designation}</div>
                                            </div>
                                        </div>
                                        <div className="text-sm font-medium text-slate-700">{emp.hours}h</div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>

                    {/* Right Column: Key Details */}
                    <div className="space-y-6">
                        <div className="bg-white rounded-xl border border-slate-100 shadow-sm p-6">
                            <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wide mb-4">Client Details</h3>
                            <div className="space-y-5">
                                <div className="flex items-start">
                                    <div className="mt-0.5 mr-3 p-1.5 rounded-md bg-emerald-50 text-emerald-600">
                                        <span className="text-xs font-bold">{clientSymbol}</span>
                                    </div>
                                    <div>
                                        <span className="block text-xs font-medium text-slate-500 uppercase">Currency</span>
                                        {isEditing ? (
                                            <select
                                                className="border border-slate-200 rounded text-sm p-1"
                                                value={formData.currency || 'USD'}
                                                onChange={(e) => setFormData({ ...formData, currency: e.target.value as Client['currency'] })}
                                            >
                                                <option value="USD">USD</option>
                                                <option value="INR">INR</option>
                                            </select>
                                        ) : (
                                            <span className="text-sm text-slate-900">{client.currency}</span>
                                        )}
                                    </div>
                                </div>

                                <hr className="border-slate-100 my-4" />

                                <div className="flex items-start">
                                    <Globe className="h-4 w-4 text-slate-400 mt-0.5 mr-3" />
                                    <div>
                                        <span className="block text-xs text-slate-500">Status</span>
                                        <span className="text-sm text-slate-900">{client.status}</span>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* Projects Tab Content */}
            {activeTab === 'projects' && (
                <div className="bg-white rounded-xl border border-slate-100 shadow-sm overflow-hidden">
                    {clientProjects.length === 0 ? (
                        <div className="text-center py-12 text-slate-500 bg-slate-50 rounded-xl border border-dashed border-slate-200">
                            <Briefcase className="h-10 w-10 mx-auto text-slate-300 mb-3" />
                            <h3 className="text-lg font-medium text-slate-900">No Projects Yet</h3>
                            <p>Projects assigned to this client will appear here.</p>
                        </div>
                    ) : (
                        <table className="w-full text-left text-sm">
                            <thead className="bg-slate-50 text-slate-500 font-medium border-b border-slate-100">
                                <tr>
                                    <th className="px-6 py-4">Code</th>
                                    <th className="px-6 py-4">Project</th>
                                    <th className="px-6 py-4">Status</th>
                                    <th className="px-6 py-4">Type</th>
                                    <th className="px-6 py-4">Hours</th>
                                    <th className="px-6 py-4">Billing</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                                {clientProjects.map(p => (
                                    <tr key={p.id} className="hover:bg-slate-50 transition-colors">
                                        <td className="px-6 py-4 font-mono text-xs text-slate-500">{p.code}</td>
                                        <td className="px-6 py-4">
                                            <div className="font-medium text-slate-900">{p.name}</div>
                                            <div className="text-xs text-slate-500">{p.estimatedHours}h estimated</div>
                                        </td>
                                        <td className="px-6 py-4">
                                            <span className={cn("px-2.5 py-1 rounded-full text-xs font-medium", PROJECT_STATUS_STYLES[p.status])}>
                                                {p.status}
                                            </span>
                                        </td>
                                        <td className="px-6 py-4 text-slate-600">{p.type}</td>
                                        <td className="px-6 py-4 text-slate-600">
                                            <div className="font-medium text-slate-900">{(p.usedHours ?? 0).toFixed(2)}h</div>
                                            <div className="text-xs text-slate-400">{Math.round(((p.usedHours ?? 0) / Math.max(p.estimatedHours, 1)) * 100)}% used</div>
                                        </td>
                                        <td className="px-6 py-4 text-slate-600">
                                            {p.billingMode === 'FIXED_FEE'
                                                ? `${currencySymbol(p.currency)}${(p.budgetAmount || 0).toLocaleString()} fixed`
                                                : `${currencySymbol(p.currency)}${p.globalRate || 0}/h`}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    )}
                </div>
            )}

            {/* Contacts Tab Content */}
            {activeTab === 'contacts' && (
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                    <div className="bg-white rounded-xl border border-slate-100 shadow-sm p-6">
                        <h3 className="text-lg font-semibold mb-4 text-slate-800">Primary Contact</h3>
                        <div className="flex items-center mb-6">
                            <div className="h-12 w-12 rounded-full bg-blue-100 text-blue-600 flex items-center justify-center font-bold mr-4">
                                {client.name.substring(0, 2).toUpperCase()}
                            </div>
                            <div>
                                <div className="font-medium text-slate-900">{client.name}</div>
                                <div className="text-xs text-slate-500">{client.companyName}</div>
                            </div>
                        </div>
                        <div className="space-y-3">
                            <div className="flex items-center text-sm text-slate-600">
                                <Mail className="h-4 w-4 mr-3 text-slate-400" />
                                {client.email || 'N/A'}
                            </div>
                            <div className="flex items-center text-sm text-slate-600">
                                <Phone className="h-4 w-4 mr-3 text-slate-400" />
                                {client.phone || 'N/A'}
                            </div>
                        </div>
                    </div>

                    <div className="lg:col-span-2 bg-white rounded-xl border border-slate-100 shadow-sm p-6">
                        <h3 className="text-lg font-semibold mb-4 text-slate-800">Project Team</h3>
                        {teamRows.length === 0 ? (
                            <p className="text-sm text-slate-500">No team members assigned to this client's projects yet.</p>
                        ) : (
                            <div className="divide-y divide-slate-100">
                                {teamRows.map((row, i) => (
                                    <div key={`${row.member.userId}-${i}`} className="flex items-center justify-between py-3">
                                        <div className="flex items-center">
                                            <div className="h-9 w-9 rounded-full bg-slate-100 text-slate-600 flex items-center justify-center text-xs font-bold mr-3">
                                                {row.user ? row.user.avatarInitials : row.member.userId.slice(0, 2).toUpperCase()}
                                            </div>
                                            <div>
                                                <div className="text-sm font-medium text-slate-900">{row.user ? row.user.name : row.member.userId}</div>
                                                <div className="text-xs text-slate-500">{row.member.role.replace(/_/g, ' ')} · {row.projectName}</div>
                                            </div>
                                        </div>
                                        <div className="text-sm font-medium text-slate-700">
                                            {row.member.billableRate ? `${currencySymbol(row.projectCurrency)}${row.member.billableRate}/h` : '—'}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                </div>
            )}

            {/* Billing Info Tab Content */}
            {activeTab === 'billing' && (
                <div className="space-y-6">
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                        <div className="bg-white p-4 rounded-xl border border-slate-100 shadow-sm">
                            <div className="text-xs text-slate-500 uppercase font-semibold mb-1">Total Invoiced</div>
                            <div className="text-2xl font-bold text-slate-900">{clientSymbol}{clientInvoices.reduce((s, i) => s + i.totalAmount, 0).toLocaleString()}</div>
                        </div>
                        <div className="bg-white p-4 rounded-xl border border-slate-100 shadow-sm">
                            <div className="text-xs text-slate-500 uppercase font-semibold mb-1">Outstanding</div>
                            <div className={cn("text-2xl font-bold", openInvoices.length > 0 ? "text-amber-600" : "text-slate-900")}>
                                {clientSymbol}{openInvoices.reduce((s, i) => s + i.balanceAmount, 0).toLocaleString()}
                            </div>
                        </div>
                        <div className="bg-white p-4 rounded-xl border border-slate-100 shadow-sm">
                            <div className="text-xs text-slate-500 uppercase font-semibold mb-1">Paid</div>
                            <div className="text-2xl font-bold text-emerald-600">{clientSymbol}{clientInvoices.reduce((s, i) => s + i.paidAmount, 0).toLocaleString()}</div>
                        </div>
                        <div className="bg-white p-4 rounded-xl border border-slate-100 shadow-sm">
                            <div className="text-xs text-slate-500 uppercase font-semibold mb-1">Invoices</div>
                            <div className="text-2xl font-bold text-slate-900">{clientInvoices.length}</div>
                        </div>
                    </div>

                    <div className="bg-white rounded-xl border border-slate-100 shadow-sm overflow-hidden">
                        {clientInvoices.length === 0 ? (
                            <div className="text-center py-12 text-slate-500 bg-slate-50 rounded-xl border border-dashed border-slate-200">
                                <Receipt className="h-10 w-10 mx-auto text-slate-300 mb-3" />
                                <h3 className="text-lg font-medium text-slate-900">No Invoices</h3>
                                <p>Invoices raised for this client will appear here.</p>
                            </div>
                        ) : (
                            <table className="w-full text-left text-sm">
                                <thead className="bg-slate-50 text-slate-500 font-medium border-b border-slate-100">
                                    <tr>
                                        <th className="px-6 py-4">Invoice No</th>
                                        <th className="px-6 py-4">Project</th>
                                        <th className="px-6 py-4">Date</th>
                                        <th className="px-6 py-4">Due Date</th>
                                        <th className="px-6 py-4">Status</th>
                                        <th className="px-6 py-4 text-right">Total</th>
                                        <th className="px-6 py-4 text-right">Balance</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {clientInvoices.map(inv => (
                                        <tr
                                            key={inv.id}
                                            onClick={() => navigate(`/admin/billing/invoices/${inv.id}`)}
                                            className="hover:bg-slate-50 transition-colors cursor-pointer"
                                        >
                                            <td className="px-6 py-4 font-mono text-xs text-slate-900">{inv.invoiceNo}</td>
                                            <td className="px-6 py-4 text-slate-600">{inv.projectName}</td>
                                            <td className="px-6 py-4 text-slate-600">{inv.date}</td>
                                            <td className="px-6 py-4 text-slate-600">{inv.dueDate}</td>
                                            <td className="px-6 py-4">
                                                <span className={cn("px-2.5 py-1 rounded-full text-xs font-medium", INVOICE_STATUS_STYLES[inv.status])}>
                                                    {inv.status}
                                                </span>
                                            </td>
                                            <td className="px-6 py-4 text-right text-slate-900 font-medium">{currencySymbol(inv.currency)}{inv.totalAmount.toLocaleString()}</td>
                                            <td className="px-6 py-4 text-right text-slate-600">{currencySymbol(inv.currency)}{inv.balanceAmount.toLocaleString()}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        )}
                    </div>
                </div>
            )}

            {/* Documents Tab Content */}
            {activeTab === 'documents' && (
                <div className="text-center py-12 text-slate-500 bg-slate-50 rounded-xl border border-dashed border-slate-200">
                    <FolderOpen className="h-10 w-10 mx-auto text-slate-300 mb-3" />
                    <h3 className="text-lg font-medium text-slate-900">No Documents</h3>
                    <p>Contracts, statements, and files shared with this client will appear here.</p>
                </div>
            )}
        </div>
    );
};

export default ClientDetail;
