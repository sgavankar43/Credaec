import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Plus, Trash2 } from 'lucide-react';
import type { Client, ProjectStatus } from '../../types/schema';
import type { DirectoryUser } from '../../services/authService';
import { authService } from '../../services/authService';
import { pmsService } from '../../services/pmsService';
import { useToast } from '../../hooks/useToast';
import { formatCurrency } from '../../lib/currency';

const CURRENCIES = ['USD', 'INR', 'EUR', 'GBP'];

interface CoreAllocationDraft {
    employeeId: string;
    assignedRole: string;
    allocatedHours: string;
    fixedPayAmount: string;
}

export const CreateProject: React.FC = () => {
    const { id } = useParams<{ id: string }>();
    const [searchParams] = useSearchParams();
    const isEdit = Boolean(id);
    const navigate = useNavigate();
    const { showToast } = useToast();

    const [clients, setClients] = useState<Client[]>([]);
    const [employees, setEmployees] = useState<DirectoryUser[]>([]);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);

    const [clientId, setClientId] = useState(searchParams.get('clientId') || '');
    const [projectCode, setProjectCode] = useState('');
    const [title, setTitle] = useState('');
    const [status, setStatus] = useState<ProjectStatus>('PLANNING');
    const [startDate, setStartDate] = useState(new Date().toISOString().slice(0, 10));
    const [endDate, setEndDate] = useState('');
    const [currencyCode, setCurrencyCode] = useState('INR');
    const [estimatedHours, setEstimatedHours] = useState('200');
    const [hourlyClientRate, setHourlyClientRate] = useState('0');
    const [manualProjectCost, setManualProjectCost] = useState('');
    const [manualExchangeRate, setManualExchangeRate] = useState('1');
    const [serverBaseRevenueLocked, setServerBaseRevenueLocked] = useState<number | null>(null);
    const [description, setDescription] = useState('');

    const [allocations, setAllocations] = useState<CoreAllocationDraft[]>([]);

    useEffect(() => {
        let active = true;
        const load = async () => {
            try {
                const [clientList, dir] = await Promise.all([
                    pmsService.listClients(),
                    authService.getDirectory(),
                ]);
                if (!active) return;
                setClients(Array.isArray(clientList) ? clientList : []);
                setEmployees(Array.isArray(dir) ? dir.filter(u => u.role === 'EMPLOYEE') : []);

                const preselectedClientId = searchParams.get('clientId');
                if (!isEdit && preselectedClientId) {
                    const matched = clientList.find(c => c.id === preselectedClientId);
                    if (matched) {
                        setClientId(matched.id);
                        setCurrencyCode(matched.defaultCurrency || 'INR');
                        setManualExchangeRate(matched.defaultCurrency === 'USD' ? '84' : matched.defaultCurrency === 'EUR' ? '90' : matched.defaultCurrency === 'GBP' ? '105' : '1');
                    }
                } else if (!isEdit && clientList.length > 0 && !preselectedClientId) {
                    setClientId(clientList[0].id);
                    setCurrencyCode(clientList[0].defaultCurrency || 'INR');
                    setManualExchangeRate(clientList[0].defaultCurrency === 'USD' ? '84' : clientList[0].defaultCurrency === 'EUR' ? '90' : clientList[0].defaultCurrency === 'GBP' ? '105' : '1');
                }

                if (id) {
                    const proj = await pmsService.getProject(id);
                    if (!active) return;
                    setClientId(proj.clientId);
                    setProjectCode(proj.projectCode);
                    setTitle(proj.title);
                    setStatus(proj.status);
                    setStartDate(proj.startDate || '');
                    setEndDate(proj.endDate || '');
                    setCurrencyCode(proj.currencyCode);
                    setEstimatedHours(String(proj.estimatedHours));
                    setHourlyClientRate(String(proj.hourlyClientRate));
                    setManualProjectCost(String(proj.manualProjectCost));
                    setManualExchangeRate(String(proj.manualExchangeRate));
                    setServerBaseRevenueLocked(proj.baseRevenueLocked);
                    setDescription(proj.description || '');
                }
            } catch (err) {
                if (active) showToast(err instanceof Error ? err.message : 'Failed to load setup form', 'error');
            } finally {
                if (active) setLoading(false);
            }
        };
        load();
        return () => {
            active = false;
        };
    }, [id, isEdit, searchParams, showToast]);

    const handleClientChange = (nextClientId: string) => {
        setClientId(nextClientId);
        const found = clients.find(c => c.id === nextClientId);
        if (found && !isEdit) {
            const cur = found.defaultCurrency || 'INR';
            setCurrencyCode(cur);
            setManualExchangeRate(cur === 'USD' ? '84' : cur === 'EUR' ? '90' : cur === 'GBP' ? '105' : '1');
        }
    };

    const handleCurrencyChange = (cur: string) => {
        setCurrencyCode(cur);
        if (cur === 'INR') {
            setManualExchangeRate('1');
        } else if (manualExchangeRate === '1') {
            setManualExchangeRate(cur === 'USD' ? '84' : cur === 'EUR' ? '90' : '105');
        }
    };

    const lockedRevenuePreview = useMemo(() => {
        const cost = Number(manualProjectCost) || 0;
        const fx = Number(manualExchangeRate) || 0;
        return Math.round(cost * fx * 100) / 100;
    }, [manualProjectCost, manualExchangeRate]);

    const committedPayPreview = useMemo(
        () => allocations.reduce((sum, a) => sum + (Number(a.fixedPayAmount) || 0), 0),
        [allocations],
    );

    const addAllocationRow = () => {
        const assignedIds = new Set(allocations.map(a => a.employeeId));
        const nextEmp = employees.find(e => !assignedIds.has(e.id));
        if (!nextEmp) {
            showToast('All employees are already added to the draft allocation list', 'info');
            return;
        }
        setAllocations(prev => [
            ...prev,
            {
                employeeId: nextEmp.id,
                assignedRole: 'BIM_ENGINEER',
                allocatedHours: '120',
                fixedPayAmount: '45000',
            },
        ]);
    };

    const updateAllocation = (idx: number, patch: Partial<CoreAllocationDraft>) => {
        setAllocations(prev => prev.map((row, i) => (i === idx ? { ...row, ...patch } : row)));
    };

    const removeAllocation = (idx: number) => {
        setAllocations(prev => prev.filter((_, i) => i !== idx));
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!clientId || !projectCode.trim() || !title.trim()) {
            showToast('Client, project code, and title are required', 'error');
            return;
        }
        if ((Number(manualProjectCost) || 0) <= 0 || (Number(manualExchangeRate) || 0) <= 0) {
            showToast('Manual project cost and FX exchange rate must be greater than zero', 'error');
            return;
        }

        const empIds = allocations.map(a => a.employeeId);
        if (new Set(empIds).size !== empIds.length) {
            showToast('Each employee can only have one core allocation per project', 'error');
            return;
        }

        setSaving(true);
        try {
            if (isEdit && id) {
                await pmsService.updateProject(id, {
                    projectCode: projectCode.trim(),
                    title: title.trim(),
                    status,
                    startDate,
                    endDate,
                    estimatedHours: Number(estimatedHours) || 0,
                    hourlyClientRate: Number(hourlyClientRate) || 0,
                    description: description.trim(),
                });
                showToast('Project details updated; the original contract and FX lock were retained', 'success');
                navigate(`/admin/projects/${id}`);
            } else {
                const created = await pmsService.createProject({
                    clientId,
                    projectCode: projectCode.trim(),
                    title: title.trim(),
                    status,
                    startDate,
                    endDate,
                    currencyCode,
                    estimatedHours: Number(estimatedHours) || 0,
                    hourlyClientRate: Number(hourlyClientRate) || 0,
                    manualProjectCost: Number(manualProjectCost),
                    manualExchangeRate: Number(manualExchangeRate),
                    description: description.trim(),
                    assignments: allocations.map(a => ({
                        employeeId: a.employeeId,
                        assignedRole: a.assignedRole.trim() || 'TEAM_MEMBER',
                        allocatedHours: Number(a.allocatedHours) || 0,
                        fixedPayAmount: Number(a.fixedPayAmount) || 0,
                    })),
                });
                showToast('Project setup saved and core team notified', 'success');
                navigate(`/admin/projects/${created.id}`);
            }
        } catch (err) {
            showToast(err instanceof Error ? err.message : 'Failed to save project', 'error');
        } finally {
            setSaving(false);
        }
    };

    if (loading) {
        return (
            <div className="erp-page">
                <div className="erp-panel p-10 text-center text-sm text-muted-ink">Loading project setup…</div>
            </div>
        );
    }

    return (
        <div className="erp-page">
            <div className="erp-page-header">
                <div className="space-y-1">
                    <Link
                        to={isEdit && id ? `/admin/projects/${id}` : '/admin/projects'}
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-ink hover:text-accent"
                    >
                        <ArrowLeft className="w-3.5 h-3.5" />
                        {isEdit ? 'Back to Project Workspace' : 'Back to Projects'}
                    </Link>
                    <h1 className="erp-page-title">
                        {isEdit ? `Edit Project Setup: ${projectCode}` : 'Manual Project Setup & FX Lock'}
                    </h1>
                    <p className="erp-page-subtitle">
                        Link to a client, lock manual contract value and FX rate into INR, and set core fixed team pay.
                    </p>
                </div>
            </div>

            <form onSubmit={handleSubmit} className="space-y-6">
                <div className="erp-panel p-6 space-y-5">
                    <div className="border-b border-rule pb-3">
                        <h2 className="text-sm font-semibold text-ink">1. Client & Project Identity</h2>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <div>
                            <label className="block text-xs font-medium text-ink-2 mb-1">
                                Client Organization <span className="text-error">*</span>
                            </label>
                            <select
                                required
                                value={clientId}
                                onChange={e => handleClientChange(e.target.value)}
                                disabled={isEdit}
                                className="erp-select"
                            >
                                <option value="">Select client…</option>
                                {clients.map(c => (
                                    <option key={c.id} value={c.id}>
                                        {c.clientName} ({c.defaultCurrency})
                                    </option>
                                ))}
                            </select>
                        </div>
                        <div>
                            <label className="block text-xs font-medium text-ink-2 mb-1">
                                Project Code <span className="text-error">*</span>
                            </label>
                            <input
                                type="text"
                                required
                                value={projectCode}
                                onChange={e => setProjectCode(e.target.value.toUpperCase())}
                                placeholder="e.g. MEP-2026-04"
                                className="erp-input font-mono"
                            />
                        </div>
                        <div>
                            <label className="block text-xs font-medium text-ink-2 mb-1">Status</label>
                            <select
                                value={status}
                                onChange={e => setStatus(e.target.value as ProjectStatus)}
                                className="erp-select"
                            >
                                <option value="PLANNING">PLANNING</option>
                                <option value="ACTIVE">ACTIVE</option>
                                <option value="ON_HOLD">ON_HOLD</option>
                                <option value="COMPLETED">COMPLETED</option>
                                <option value="CANCELLED">CANCELLED</option>
                            </select>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <div className="md:col-span-2">
                            <label className="block text-xs font-medium text-ink-2 mb-1">
                                Project Title <span className="text-error">*</span>
                            </label>
                            <input
                                type="text"
                                required
                                value={title}
                                onChange={e => setTitle(e.target.value)}
                                placeholder="e.g. HVAC & Electrical BIM Coordination"
                                className="erp-input"
                            />
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                            <div>
                                <label className="block text-xs font-medium text-ink-2 mb-1">Start Date</label>
                                <input
                                    type="date"
                                    value={startDate}
                                    onChange={e => setStartDate(e.target.value)}
                                    className="erp-input"
                                />
                            </div>
                            <div>
                                <label className="block text-xs font-medium text-ink-2 mb-1">Target End</label>
                                <input
                                    type="date"
                                    value={endDate}
                                    onChange={e => setEndDate(e.target.value)}
                                    className="erp-input"
                                />
                            </div>
                        </div>
                    </div>

                    <div>
                        <label className="block text-xs font-medium text-ink-2 mb-1">Scope Description</label>
                        <textarea
                            rows={2}
                            value={description}
                            onChange={e => setDescription(e.target.value)}
                            placeholder="Key deliverables, LOD level, milestone boundaries..."
                            className="erp-input"
                        />
                    </div>
                </div>

                <div className="erp-panel p-6 space-y-5">
                    <div className="border-b border-rule pb-3 flex flex-wrap items-center justify-between gap-2">
                        <div>
                            <h2 className="text-sm font-semibold text-ink">2. Manual Contract Value & FX Locking</h2>
                            <p className="text-xs text-muted-ink">
                                {isEdit
                                    ? 'Contract currency, quoted cost, and setup FX rate stay locked to preserve historical revenue.'
                                    : 'Locks base revenue in INR at setup time so historical audits remain immune to FX volatility.'}
                            </p>
                        </div>
                        <div className="text-right">
                            <div className="text-xs font-medium text-muted-ink">
                                {isEdit
                                    ? 'Locked Base Revenue (server-computed)'
                                    : 'Base Revenue Preview (computed & locked by server)'}
                            </div>
                            <div className="text-lg font-bold font-mono text-accent">
                                {formatCurrency(
                                    isEdit && serverBaseRevenueLocked !== null
                                        ? serverBaseRevenueLocked
                                        : lockedRevenuePreview,
                                    'INR',
                                    2,
                                )}
                            </div>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
                        <div>
                            <label className="block text-xs font-medium text-ink-2 mb-1">Contract Currency</label>
                            <select
                                value={currencyCode}
                                onChange={e => handleCurrencyChange(e.target.value)}
                                disabled={isEdit}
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
                            <label className="block text-xs font-medium text-ink-2 mb-1">
                                Manual Cost ({currencyCode}) <span className="text-error">*</span>
                            </label>
                            <input
                                type="number"
                                step="0.01"
                                min="0.01"
                                required
                                value={manualProjectCost}
                                onChange={e => setManualProjectCost(e.target.value)}
                                disabled={isEdit}
                                placeholder="e.g. 18500"
                                className="erp-input font-mono"
                            />
                        </div>
                        <div>
                            <label className="block text-xs font-medium text-ink-2 mb-1">
                                Exchange Rate (1 {currencyCode} = ? INR) <span className="text-error">*</span>
                            </label>
                            <input
                                type="number"
                                step="0.0001"
                                min="0.0001"
                                required
                                value={manualExchangeRate}
                                onChange={e => setManualExchangeRate(e.target.value)}
                                disabled={isEdit}
                                className="erp-input font-mono"
                            />
                        </div>
                        <div>
                            <label className="block text-xs font-medium text-ink-2 mb-1">Estimated Hours</label>
                            <input
                                type="number"
                                step="0.5"
                                min="0"
                                value={estimatedHours}
                                onChange={e => setEstimatedHours(e.target.value)}
                                className="erp-input font-mono"
                            />
                        </div>
                        <div>
                            <label className="block text-xs font-medium text-ink-2 mb-1">
                                Hourly Client Rate ({currencyCode})
                            </label>
                            <input
                                type="number"
                                step="0.01"
                                min="0"
                                value={hourlyClientRate}
                                onChange={e => setHourlyClientRate(e.target.value)}
                                className="erp-input font-mono"
                            />
                        </div>
                    </div>
                </div>

                {!isEdit ? (
                    <div className="erp-panel p-6 space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-rule pb-3">
                            <div>
                                <h2 className="text-sm font-semibold text-ink">
                                    3. Core Team Allocation & Fixed Project Pay (Base INR)
                                </h2>
                                <p className="text-xs text-muted-ink">
                                    Negotiated fixed payouts for the baseline scope. Additional contributors can also be
                                    added on the Project Workspace page.
                                </p>
                            </div>
                            <button type="button" onClick={addAllocationRow} className="erp-btn erp-btn-secondary">
                                <Plus className="w-4 h-4" />
                                Add Team Member
                            </button>
                        </div>

                        {allocations.length === 0 ? (
                            <div className="p-6 text-center bg-paper-2/50 rounded border border-dashed border-rule text-xs text-muted-ink">
                                No core team members added yet. Click “Add Team Member” to assign fixed project pay now,
                                or allocate them later from Project Detail.
                            </div>
                        ) : (
                            <div className="space-y-3">
                                {allocations.map((row, idx) => (
                                    <div
                                        key={`${row.employeeId}-${idx}`}
                                        className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end p-3 bg-paper-2/50 rounded border border-rule"
                                    >
                                        <div className="md:col-span-4">
                                            <label className="block text-[11px] font-medium text-muted-ink mb-1">
                                                Employee
                                            </label>
                                            <select
                                                value={row.employeeId}
                                                onChange={e => updateAllocation(idx, { employeeId: e.target.value })}
                                                className="erp-select"
                                            >
                                                {employees.map(emp => (
                                                    <option key={emp.id} value={emp.id}>
                                                        {emp.employeeCode ? `[${emp.employeeCode}] ` : ''}
                                                        {emp.name}
                                                    </option>
                                                ))}
                                            </select>
                                        </div>
                                        <div className="md:col-span-3">
                                            <label className="block text-[11px] font-medium text-muted-ink mb-1">
                                                Project Role
                                            </label>
                                            <input
                                                type="text"
                                                value={row.assignedRole}
                                                onChange={e => updateAllocation(idx, { assignedRole: e.target.value })}
                                                placeholder="BIM_LEAD / DRAFTER"
                                                className="erp-input"
                                            />
                                        </div>
                                        <div className="md:col-span-2">
                                            <label className="block text-[11px] font-medium text-muted-ink mb-1">
                                                Allocated Hours
                                            </label>
                                            <input
                                                type="number"
                                                step="0.5"
                                                min="0"
                                                value={row.allocatedHours}
                                                onChange={e => updateAllocation(idx, { allocatedHours: e.target.value })}
                                                className="erp-input font-mono"
                                            />
                                        </div>
                                        <div className="md:col-span-2">
                                            <label className="block text-[11px] font-medium text-muted-ink mb-1">
                                                Fixed Pay (INR)
                                            </label>
                                            <input
                                                type="number"
                                                step="1"
                                                min="0"
                                                value={row.fixedPayAmount}
                                                onChange={e => updateAllocation(idx, { fixedPayAmount: e.target.value })}
                                                className="erp-input font-mono"
                                            />
                                        </div>
                                        <div className="md:col-span-1 flex justify-end">
                                            <button
                                                type="button"
                                                onClick={() => removeAllocation(idx)}
                                                className="p-2 rounded text-muted-ink hover:text-error hover:bg-paper"
                                                title="Remove row"
                                            >
                                                <Trash2 className="w-4 h-4" />
                                            </button>
                                        </div>
                                    </div>
                                ))}

                                <div className="flex flex-wrap items-center justify-between pt-2 text-xs text-ink-2">
                                    <span>Committed Core Payouts: {formatCurrency(committedPayPreview, 'INR', 0)}</span>
                                    <span className="font-semibold">
                                        Draft Baseline Margin Preview (before server FX lock &amp; CRs):{' '}
                                        {formatCurrency(lockedRevenuePreview - committedPayPreview, 'INR', 0)}
                                    </span>
                                </div>
                            </div>
                        )}
                    </div>
                ) : (
                    <div className="erp-panel p-4 text-xs text-muted-ink">
                        Manage core team fixed payouts, approvals, and last-minute change orders directly on the{' '}
                        <Link to={`/admin/projects/${id}`} className="text-accent font-medium hover:underline">
                            Project Workspace
                        </Link>{' '}
                        to keep the Payout Ledger synchronized.
                    </div>
                )}

                <div className="flex items-center justify-end gap-3">
                    <Link
                        to={isEdit && id ? `/admin/projects/${id}` : '/admin/projects'}
                        className="erp-btn erp-btn-secondary"
                    >
                        Cancel
                    </Link>
                    <button type="submit" disabled={saving} className="erp-btn erp-btn-primary">
                        {saving ? 'Saving...' : isEdit ? 'Save Project Contract' : 'Create Project & Lock FX'}
                    </button>
                </div>
            </form>
        </div>
    );
};
