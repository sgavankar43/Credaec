import React, { useState, useEffect, useRef } from 'react';
import { Plus, Search, Filter, MoreVertical, X, Building2, Mail, Phone, DollarSign, Power, Trash2 } from 'lucide-react';
import { cn } from '../../lib/utils';
import { useNavigate } from 'react-router-dom';
import { apiClient } from '../../services/apiClient';
import { useToast } from '../../hooks/useToast';
import { useRefreshOnFocus } from '../../hooks/useRefreshOnFocus';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import type { Client, Project } from '../../types/schema';

const ClientListPage: React.FC = () => {
    const navigate = useNavigate();
    const { success } = useToast();
    const [searchTerm, setSearchTerm] = useState('');
    const [showFilters, setShowFilters] = useState(false);
    const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'INACTIVE'>('ALL');
    const [clients, setClients] = useState<Client[]>([]);
    const [projects, setProjects] = useState<Project[]>([]);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [activeMenuId, setActiveMenuId] = useState<string | null>(null);
    const [clientToDelete, setClientToDelete] = useState<Client | null>(null);
    const menuRef = useRef<HTMLDivElement>(null);
    const filterRef = useRef<HTMLDivElement>(null);
    const activeMenuIdRef = useRef<string | null>(null);
    const showFiltersRef = useRef(false);

    useEffect(() => {
        activeMenuIdRef.current = activeMenuId;
        showFiltersRef.current = showFilters;
    });
    const [formData, setFormData] = useState({
        name: '',
        companyName: '',
        email: '',
        phone: '',
        currency: 'USD' as 'USD' | 'INR',
        status: 'ACTIVE' as 'ACTIVE' | 'INACTIVE'
    });

    const refreshClients = () => {
        apiClient.get<Client[]>('/clients').then(setClients).catch(() => {});
    };

    useEffect(() => {
        refreshClients();
        apiClient.get<Project[]>('/projects').then(setProjects).catch(() => {});
    }, []);

    useRefreshOnFocus(refreshClients);

    useEffect(() => {
        const handler = (e: MouseEvent) => {
            if (activeMenuIdRef.current && menuRef.current && !menuRef.current.contains(e.target as Node)) {
                setActiveMenuId(null);
            }
            if (showFiltersRef.current && filterRef.current && !filterRef.current.contains(e.target as Node)) {
                setShowFilters(false);
            }
        };
        document.addEventListener('mousedown', handler);
        return () => document.removeEventListener('mousedown', handler);
    }, []);

    const handleOpenModal = () => setIsModalOpen(true);
    const handleCloseModal = () => {
        setIsModalOpen(false);
        setFormData({
            name: '',
            companyName: '',
            email: '',
            phone: '',
            currency: 'USD',
            status: 'ACTIVE'
        });
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        await apiClient.post('/clients', {
            name: formData.name,
            companyName: formData.companyName || formData.name,
            email: formData.email,
            phone: formData.phone,
            currency: formData.currency,
            status: formData.status
        });
        refreshClients();
        handleCloseModal();
        success(`Client "${formData.name}" created successfully.`);
    };

    const handleToggleStatus = async (client: Client) => {
        const newStatus = client.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
        await apiClient.put(`/clients/${client.id}`, { status: newStatus });
        refreshClients();
        setActiveMenuId(null);
        success(`${client.name} is now ${newStatus.toLowerCase()}.`);
    };

    const handleDelete = (client: Client) => {
        setClientToDelete(client);
        setActiveMenuId(null);
    };

    const confirmDelete = async () => {
        if (clientToDelete) {
            await apiClient.delete(`/clients/${clientToDelete.id}`);
            refreshClients();
            success(`Client "${clientToDelete.name}" removed.`);
        }
        setClientToDelete(null);
    };

    const filteredClients = clients.filter(c =>
        (statusFilter === 'ALL' || c.status === statusFilter) &&
        (c.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
            c.companyName.toLowerCase().includes(searchTerm.toLowerCase()))
    );
    const projectCounts = new Map<string, number>();
    projects.forEach(p => {
        projectCounts.set(p.clientId, (projectCounts.get(p.clientId) || 0) + 1);
    });

    return (
        <div className="space-y-6 animate-in fade-in duration-500">
            {/* Page Header */}
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div>
                    <h1 className="text-3xl font-bold tracking-tight text-slate-900 font-sans">Clients</h1>
                    <p className="text-slate-500 mt-1">Manage your client base and billing details.</p>
                </div>

                <button
                    onClick={handleOpenModal}
                    className="flex items-center px-4 py-2 bg-blue-600 rounded-lg text-sm font-medium text-white hover:bg-blue-700 transition-colors shadow-sm ring-offset-2 focus:ring-2 ring-blue-500"
                >
                    <Plus className="h-4 w-4 mr-2" />
                    Add Client
                </button>
            </div>

            {/* Filters */}
            <div className="flex items-center space-x-4 bg-white p-4 rounded-xl border border-slate-100 shadow-sm">
                <div className="relative flex-1 max-w-md">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                    <input
                        type="text"
                        placeholder="Search clients..."
                        className="w-full pl-10 pr-4 py-2 border-slate-200 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                    />
                </div>
                <div ref={filterRef} className="relative">
                    <button
                        onClick={() => setShowFilters(s => !s)}
                        className={cn(
                            "flex items-center px-3 py-2 border rounded-lg text-sm transition-colors",
                            statusFilter !== 'ALL' ? "border-blue-300 text-blue-700 bg-blue-50/50" : "border-slate-200 text-slate-600 hover:bg-slate-50"
                        )}
                    >
                        <Filter className="h-4 w-4 mr-2" />
                        Filters
                        {statusFilter !== 'ALL' && (
                            <span className="ml-2 px-1.5 py-0.5 bg-blue-100 text-blue-700 rounded text-xs">{statusFilter}</span>
                        )}
                    </button>
                    {showFilters && (
                        <div className="absolute right-0 top-11 w-44 bg-white rounded-lg shadow-lg border border-slate-100 py-1 z-20">
                            {(['ALL', 'ACTIVE', 'INACTIVE'] as const).map(s => (
                                <button
                                    key={s}
                                    onClick={() => { setStatusFilter(s); setShowFilters(false); }}
                                    className={cn(
                                        "w-full text-left px-4 py-2 text-sm hover:bg-slate-50",
                                        statusFilter === s ? 'text-blue-600 font-medium' : 'text-slate-700'
                                    )}
                                >
                                    {s === 'ALL' ? 'All Statuses' : s}
                                </button>
                            ))}
                        </div>
                    )}
                </div>
            </div>

            {/* Clients Table */}
            <div ref={menuRef} className="bg-white rounded-xl border border-slate-100 shadow-sm overflow-hidden">
                <table className="w-full text-left text-sm">
                    <thead className="bg-slate-50 text-slate-500 font-medium border-b border-slate-100">
                        <tr>
                            <th className="px-6 py-4">Client Name</th>
                            <th className="px-6 py-4">Email</th>
                            <th className="px-6 py-4">Currency</th>
                            <th className="px-6 py-4">Total Projects</th>
                            <th className="px-6 py-4">Status</th>
                            <th className="px-6 py-4"></th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                        {filteredClients.length === 0 && (
                            <tr>
                                <td colSpan={6} className="px-6 py-12 text-center text-slate-500">
                                    No clients match your search or filters.
                                </td>
                            </tr>
                        )}
                        {filteredClients.map((client) => (
                            <tr
                                key={client.id}
                                className="hover:bg-slate-50 transition-colors group cursor-pointer"
                                onClick={() => navigate(`/admin/clients/${client.id}`)}
                            >
                                <td className="px-6 py-4">
                                    <div className="flex items-center">
                                        <div className="h-10 w-10 rounded-full bg-blue-100 text-blue-600 flex items-center justify-center font-bold mr-3">
                                            {client.name.substring(0, 2).toUpperCase()}
                                        </div>
                                        <div>
                                            <div className="font-medium text-slate-900">{client.name}</div>
                                            <div className="text-slate-500 text-xs">{client.companyName}</div>
                                        </div>
                                    </div>
                                </td>
                                <td className="px-6 py-4 text-slate-600">
                                    <div className="flex items-center">
                                        <Mail className="h-3 w-3 mr-1 text-slate-400" />
                                        {client.email || '—'}
                                    </div>
                                </td>
                                <td className="px-6 py-4 text-slate-600">
                                    <span className="font-mono bg-slate-100 px-2 py-1 rounded text-xs">{client.currency}</span>
                                </td>
                                <td className="px-6 py-4 text-slate-900 font-medium">
                                    {projectCounts.get(client.id) || 0} Projects
                                </td>
                                <td className="px-6 py-4">
                                    <span className={cn("px-2.5 py-1 rounded-full text-xs font-medium",
                                        client.status === 'ACTIVE' ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600"
                                    )}>
                                        {client.status}
                                    </span>
                                </td>
                                <td className="px-6 py-4 text-right relative">
                                    <button
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            setActiveMenuId(activeMenuId === client.id ? null : client.id);
                                        }}
                                        className="p-2 hover:bg-slate-100 rounded-full text-slate-400 hover:text-slate-600 transition-colors"
                                    >
                                        <MoreVertical className="h-4 w-4" />
                                    </button>
                                    {activeMenuId === client.id && (
                                        <div className="absolute right-6 top-10 w-44 bg-white rounded-lg shadow-lg border border-slate-100 py-1 z-20">
                                            <button
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    handleToggleStatus(client);
                                                }}
                                                className="w-full text-left px-4 py-2 text-sm text-slate-700 hover:bg-slate-50 flex items-center"
                                            >
                                                <Power className="h-4 w-4 mr-2 text-slate-400" />
                                                {client.status === 'ACTIVE' ? 'Deactivate' : 'Activate'}
                                            </button>
                                            <button
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    handleDelete(client);
                                                }}
                                                className="w-full text-left px-4 py-2 text-sm text-red-600 hover:bg-red-50 flex items-center"
                                            >
                                                <Trash2 className="h-4 w-4 mr-2" />
                                                Remove
                                            </button>
                                        </div>
                                    )}
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>

            <ConfirmDialog
                isOpen={!!clientToDelete}
                title="Remove Client"
                message={clientToDelete ? `Are you sure you want to remove ${clientToDelete.name}? This action cannot be undone.` : ''}
                confirmLabel="Remove"
                confirmVariant="danger"
                onConfirm={confirmDelete}
                onCancel={() => setClientToDelete(null)}
            />

            {/* Add Client Modal */}
            {isModalOpen && (
                <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
                    <div className="bg-white rounded-xl shadow-2xl w-full max-w-md animate-in fade-in zoom-in duration-200">
                        <div className="flex items-center justify-between p-6 border-b border-slate-100">
                            <div>
                                <h2 className="text-lg font-semibold text-slate-900">Add New Client</h2>
                                <p className="text-sm text-slate-500">Create a client record</p>
                            </div>
                            <button
                                onClick={handleCloseModal}
                                className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-50 rounded-full transition-colors"
                            >
                                <X className="h-5 w-5" />
                            </button>
                        </div>

                        <form onSubmit={handleSubmit} className="p-6 space-y-4">
                            <div className="space-y-1.5">
                                <label className="text-xs font-medium text-slate-700">Client Name</label>
                                <div className="relative">
                                    <Building2 className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                                    <input
                                        type="text"
                                        required
                                        className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all"
                                        placeholder="Acme Corp"
                                        value={formData.name}
                                        onChange={e => setFormData({ ...formData, name: e.target.value })}
                                    />
                                </div>
                            </div>

                            <div className="space-y-1.5">
                                <label className="text-xs font-medium text-slate-700">Company Name</label>
                                <input
                                    type="text"
                                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all"
                                    placeholder="Acme Corporation Pvt Ltd"
                                    value={formData.companyName}
                                    onChange={e => setFormData({ ...formData, companyName: e.target.value })}
                                />
                            </div>

                            <div className="grid grid-cols-2 gap-4">
                                <div className="space-y-1.5">
                                    <label className="text-xs font-medium text-slate-700">Email</label>
                                    <div className="relative">
                                        <Mail className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                                        <input
                                            type="email"
                                            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all"
                                            placeholder="client@example.com"
                                            value={formData.email}
                                            onChange={e => setFormData({ ...formData, email: e.target.value })}
                                        />
                                    </div>
                                </div>
                                <div className="space-y-1.5">
                                    <label className="text-xs font-medium text-slate-700">Phone</label>
                                    <div className="relative">
                                        <Phone className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                                        <input
                                            type="tel"
                                            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all"
                                            placeholder="+1 234 567 890"
                                            value={formData.phone}
                                            onChange={e => setFormData({ ...formData, phone: e.target.value })}
                                        />
                                    </div>
                                </div>
                            </div>

                            <div className="grid grid-cols-2 gap-4">
                                <div className="space-y-1.5">
                                    <label className="text-xs font-medium text-slate-700">Currency</label>
                                    <div className="relative">
                                        <DollarSign className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                                        <select
                                            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all appearance-none bg-white"
                                            value={formData.currency}
                                            onChange={e => setFormData({ ...formData, currency: e.target.value as 'USD' | 'INR' })}
                                        >
                                            <option value="USD">USD</option>
                                            <option value="INR">INR</option>
                                        </select>
                                    </div>
                                </div>
                                <div className="space-y-1.5">
                                    <label className="text-xs font-medium text-slate-700">Status</label>
                                    <select
                                        className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all appearance-none bg-white"
                                        value={formData.status}
                                        onChange={e => setFormData({ ...formData, status: e.target.value as 'ACTIVE' | 'INACTIVE' })}
                                    >
                                        <option value="ACTIVE">Active</option>
                                        <option value="INACTIVE">Inactive</option>
                                    </select>
                                </div>
                            </div>

                            <div className="pt-4 flex items-center space-x-3">
                                <button
                                    type="button"
                                    onClick={handleCloseModal}
                                    className="flex-1 px-4 py-2.5 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    className="flex-1 px-4 py-2.5 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors shadow-sm shadow-blue-200"
                                >
                                    Create Client
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
};

export default ClientListPage;
