import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
    ArrowLeft,
    Clock,
    Edit2,
    GitPullRequest,
    Plus,
    Trash2,
    UserPlus,
    Users,
    X,
} from 'lucide-react';
import type {
    ChangeRequest,
    ChangeRequestStatus,
    PayModel,
    PayoutStatus,
    ProjectTeamPayoutsResponse,
    TimeLog,
    WorkType,
} from '../../types/schema';
import type { DirectoryUser } from '../../services/authService';
import { authService } from '../../services/authService';
import { pmsService } from '../../services/pmsService';
import { useToast } from '../../hooks/useToast';
import { formatCurrency } from '../../lib/currency';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';

const PAYOUT_STATUSES: PayoutStatus[] = ['PENDING', 'APPROVED', 'PAID'];
const CR_STATUSES: ChangeRequestStatus[] = ['OPEN', 'IN_PROGRESS', 'COMPLETED'];

function involvementBadge(involvement: string) {
    if (involvement === 'CORE_AND_VARIABLE') {
        return <span className="erp-chip erp-chip-accent">Core + CR</span>;
    }
    if (involvement === 'VARIABLE_ONLY') {
        return <span className="erp-chip erp-chip-warning">CR Specialist</span>;
    }
    return <span className="erp-chip erp-chip-neutral">Core Team</span>;
}

export const ProjectDetail: React.FC = () => {
    const { id } = useParams<{ id: string }>();
    const navigate = useNavigate();
    const { showToast } = useToast();

    const [workspace, setWorkspace] = useState<ProjectTeamPayoutsResponse | null>(null);
    const [changeRequests, setChangeRequests] = useState<ChangeRequest[]>([]);
    const [timeLogs, setTimeLogs] = useState<TimeLog[]>([]);
    const [employees, setEmployees] = useState<DirectoryUser[]>([]);
    const [loading, setLoading] = useState(true);
    const [workTypeFilter, setWorkTypeFilter] = useState<'ALL' | WorkType>('ALL');

    // Modals
    const [coreModalOpen, setCoreModalOpen] = useState(false);
    const [coreEmpId, setCoreEmpId] = useState('');
    const [coreRole, setCoreRole] = useState('BIM_ENGINEER');
    const [coreHours, setCoreHours] = useState('120');
    const [corePay, setCorePay] = useState('45000');

    const [crModalOpen, setCrModalOpen] = useState(false);
    const [crTitle, setCrTitle] = useState('');
    const [crDescription, setCrDescription] = useState('');
    const [crBillable, setCrBillable] = useState(true);
    const [crFee, setCrFee] = useState('0');

    const [crStaffModalTarget, setCrStaffModalTarget] = useState<ChangeRequest | null>(null);
    const [crEmpId, setCrEmpId] = useState('');
    const [crPayModel, setCrPayModel] = useState<PayModel>('FLAT');
    const [crHours, setCrHours] = useState('0');
    const [crRateOrFlat, setCrRateOrFlat] = useState('15000');

    const [removeCoreTarget, setRemoveCoreTarget] = useState<{ assignmentId: string; name: string } | null>(null);
    const [submitting, setSubmitting] = useState(false);

    const loadAll = useCallback(async () => {
        if (!id) return;
        setLoading(true);
        try {
            const [teamData, crList, logs, dir] = await Promise.all([
                pmsService.getProjectTeamPayouts(id),
                pmsService.listChangeRequests(id),
                pmsService.listTimeLogs({ projectId: id }),
                authService.getDirectory(),
            ]);
            setWorkspace(teamData);
            setChangeRequests(Array.isArray(crList) ? crList : []);
            setTimeLogs(Array.isArray(logs) ? logs : []);
            const empOnly = Array.isArray(dir) ? dir.filter(u => u.role === 'EMPLOYEE') : [];
            setEmployees(empOnly);
            if (!crEmpId && empOnly.length > 0) setCrEmpId(empOnly[0].id);
        } catch (err) {
            showToast(err instanceof Error ? err.message : 'Failed to load project workspace', 'error');
        } finally {
            setLoading(false);
        }
    }, [id, showToast, crEmpId]);

    useEffect(() => {
        loadAll();
    }, [loadAll]);

    const openCoreModal = () => {
        const alreadyCore = new Set(
            (workspace?.contributors || []).filter(c => c.assignmentId).map(c => c.employeeId),
        );
        const candidate = employees.find(e => !alreadyCore.has(e.id)) || employees[0];
        setCoreEmpId(candidate?.id || '');
        setCoreRole('BIM_ENGINEER');
        setCoreHours('120');
        setCorePay('45000');
        setCoreModalOpen(true);
    };

    const handleAddCoreMember = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!id || !coreEmpId) return;
        setSubmitting(true);
        try {
            await pmsService.addProjectAssignment(id, {
                employeeId: coreEmpId,
                assignedRole: coreRole.trim() || 'TEAM_MEMBER',
                allocatedHours: Number(coreHours) || 0,
                fixedPayAmount: Number(corePay) || 0,
            });
            showToast('Core member assigned and logged in Payout Ledger', 'success');
            setCoreModalOpen(false);
            await loadAll();
        } catch (err) {
            showToast(err instanceof Error ? err.message : 'Failed to assign core member', 'error');
        } finally {
            setSubmitting(false);
        }
    };

    const handleUpdateCoreStatus = async (assignmentId: string, payoutStatus: PayoutStatus) => {
        if (!id) return;
        try {
            await pmsService.updateProjectAssignment(id, assignmentId, { payoutStatus });
            showToast(`Base payout marked ${payoutStatus}`, 'success');
            await loadAll();
        } catch (err) {
            showToast(err instanceof Error ? err.message : 'Failed to update payout status', 'error');
        }
    };

    const handleRemoveCore = async () => {
        if (!id || !removeCoreTarget) return;
        try {
            await pmsService.removeProjectAssignment(id, removeCoreTarget.assignmentId);
            showToast(`Removed ${removeCoreTarget.name} from core team`, 'success');
            setRemoveCoreTarget(null);
            await loadAll();
        } catch (err) {
            showToast(err instanceof Error ? err.message : 'Failed to remove assignment', 'error');
            setRemoveCoreTarget(null);
        }
    };

    const handleCreateCr = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!id || !crTitle.trim()) return;
        setSubmitting(true);
        try {
            await pmsService.createChangeRequest(id, {
                title: crTitle.trim(),
                description: crDescription.trim(),
                isBillable: crBillable,
                clientExtraFee: crBillable ? Number(crFee) || 0 : 0,
            });
            showToast('Change request recorded', 'success');
            setCrModalOpen(false);
            setCrTitle('');
            setCrDescription('');
            setCrBillable(true);
            setCrFee('0');
            await loadAll();
        } catch (err) {
            showToast(err instanceof Error ? err.message : 'Failed to create change request', 'error');
        } finally {
            setSubmitting(false);
        }
    };

    const handleCrStatusChange = async (crId: string, nextStatus: ChangeRequestStatus) => {
        try {
            await pmsService.updateChangeRequest(crId, { status: nextStatus });
            showToast(`Change request marked ${nextStatus}`, 'success');
            await loadAll();
        } catch (err) {
            showToast(err instanceof Error ? err.message : 'Failed to update CR status', 'error');
        }
    };

    const handleAssignCrEmployee = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!crStaffModalTarget || !crEmpId) return;
        setSubmitting(true);
        try {
            await pmsService.assignEmployeeToChangeRequest(crStaffModalTarget.id, {
                employeeId: crEmpId,
                payModel: crPayModel,
                hoursWorked: Number(crHours) || 0,
                rateOrFlatFee: Number(crRateOrFlat) || 0,
            });
            showToast('Differential payout assignment added and employee notified', 'success');
            setCrStaffModalTarget(null);
            await loadAll();
        } catch (err) {
            showToast(err instanceof Error ? err.message : 'Failed to assign employee to CR', 'error');
        } finally {
            setSubmitting(false);
        }
    };

    const handleCrPayoutStatus = async (crId: string, assignmentId: string, payoutStatus: PayoutStatus) => {
        try {
            await pmsService.updateChangeRequestAssignment(crId, assignmentId, { payoutStatus });
            showToast(`Change request payout marked ${payoutStatus}`, 'success');
            await loadAll();
        } catch (err) {
            showToast(err instanceof Error ? err.message : 'Failed to update payout status', 'error');
        }
    };

    const handleDeleteLog = async (logId: string) => {
        try {
            await pmsService.deleteTimeLog(logId);
            showToast('Time log deleted', 'success');
            await loadAll();
        } catch (err) {
            showToast(err instanceof Error ? err.message : 'Failed to delete time log', 'error');
        }
    };

    if (loading) {
        return (
            <div className="erp-page">
                <div className="erp-panel p-10 text-center text-sm text-muted-ink">Loading project workspace…</div>
            </div>
        );
    }

    if (!workspace) {
        return (
            <div className="erp-page">
                <div className="erp-panel p-10 text-center">
                    <p className="text-sm font-medium text-ink">Project not found.</p>
                    <button
                        type="button"
                        onClick={() => navigate('/admin/projects')}
                        className="erp-btn erp-btn-secondary mt-4"
                    >
                        Back to Projects
                    </button>
                </div>
            </div>
        );
    }

    const { financialSummary: fin, contributors } = workspace;
    const filteredLogs =
        workTypeFilter === 'ALL' ? timeLogs : timeLogs.filter(l => l.workType === workTypeFilter);

    return (
        <div className="erp-page">
            <div className="erp-page-header">
                <div className="space-y-1">
                    <div className="flex items-center gap-3 text-xs text-muted-ink">
                        <Link to="/admin/projects" className="inline-flex items-center gap-1 hover:text-accent">
                            <ArrowLeft className="w-3.5 h-3.5" />
                            Projects
                        </Link>
                        <span>/</span>
                        <Link to={`/admin/clients/${workspace.client.id}`} className="hover:text-accent">
                            {workspace.client.clientName}
                        </Link>
                    </div>
                    <div className="flex flex-wrap items-center gap-3">
                        <span className="text-sm font-mono font-semibold text-accent">{workspace.projectCode}</span>
                        <h1 className="erp-page-title">{workspace.title}</h1>
                        <span
                            className={`erp-chip ${
                                workspace.status === 'ACTIVE'
                                    ? 'erp-chip-success'
                                    : workspace.status === 'ON_HOLD'
                                      ? 'erp-chip-warning'
                                      : 'erp-chip-neutral'
                            }`}
                        >
                            {workspace.status}
                        </span>
                    </div>
                    <p className="erp-page-subtitle">
                        Contract: {formatCurrency(workspace.manualProjectCost, fin.currencyCode, 0)} @{' '}
                        {fin.manualExchangeRate} INR | Timeline: {workspace.startDate || 'TBD'} to{' '}
                        {workspace.endDate || 'Ongoing'}
                    </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    <Link to={`/admin/projects/${workspace.projectId}/edit`} className="erp-btn erp-btn-secondary">
                        <Edit2 className="w-4 h-4" />
                        Edit Contract
                    </Link>
                    <button type="button" onClick={openCoreModal} className="erp-btn erp-btn-secondary">
                        <UserPlus className="w-4 h-4" />
                        Assign Core Member
                    </button>
                    <button type="button" onClick={() => setCrModalOpen(true)} className="erp-btn erp-btn-primary">
                        <GitPullRequest className="w-4 h-4" />
                        Add Change Request
                    </button>
                </div>
            </div>

            <div className="erp-ledger">
                <div className="erp-ledger-cell">
                    <span className="erp-ledger-label">Locked Base Revenue</span>
                    <div className="erp-ledger-value text-ink">
                        {formatCurrency(fin.baseRevenueLocked, 'INR', 0)}
                    </div>
                    <span className="text-xs text-muted-ink">
                        CR Revenue: +{formatCurrency(fin.totalCrRevenue, 'INR', 0)}
                    </span>
                </div>
                <div className="erp-ledger-cell">
                    <span className="erp-ledger-label">Total Project Revenue</span>
                    <div className="erp-ledger-value text-ink">
                        {formatCurrency(fin.totalProjectRevenue, 'INR', 0)}
                    </div>
                    <span className="text-xs text-muted-ink">Est {workspace.estimatedHours}h baseline</span>
                </div>
                <div className="erp-ledger-cell">
                    <span className="erp-ledger-label">Unified Team Payout</span>
                    <div className="erp-ledger-value text-ink">
                        {formatCurrency(fin.totalTeamPayout, 'INR', 0)}
                    </div>
                    <span className="text-xs text-muted-ink">{contributors.length} total contributors</span>
                </div>
                <div className="erp-ledger-cell">
                    <span className="erp-ledger-label">Net Profit & Margin</span>
                    <div className={`erp-ledger-value ${fin.netProfit >= 0 ? 'text-success' : 'text-error'}`}>
                        {formatCurrency(fin.netProfit, 'INR', 0)}
                    </div>
                    <span className="text-xs text-muted-ink">{fin.marginPercent.toFixed(1)}% gross margin</span>
                </div>
            </div>

            {/* Unified Contributor Roster & Payouts */}
            <div className="erp-panel overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-b border-rule bg-paper-2/40">
                    <div className="flex items-center gap-2">
                        <Users className="w-4 h-4 text-accent" />
                        <div>
                            <h2 className="text-sm font-semibold text-ink">Unified Contributor Roster & Payouts</h2>
                            <p className="text-xs text-muted-ink">
                                Merges core baseline team with last-minute change request specialists.
                            </p>
                        </div>
                    </div>
                    <button type="button" onClick={openCoreModal} className="erp-btn erp-btn-secondary text-xs">
                        <Plus className="w-3.5 h-3.5" />
                        Assign Core Member
                    </button>
                </div>

                {contributors.length === 0 ? (
                    <div className="p-8 text-center text-sm text-muted-ink">
                        No core team or change request contributors assigned yet.
                    </div>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="erp-table">
                            <thead>
                                <tr>
                                    <th>Employee</th>
                                    <th>Involvement & Role</th>
                                    <th className="text-right">Base Hrs (Est)</th>
                                    <th className="text-right">CR Hrs</th>
                                    <th className="text-right">Base Pay</th>
                                    <th>Base Status</th>
                                    <th className="text-right">Change Pay</th>
                                    <th className="text-right">Total Paid</th>
                                    <th className="text-right">Action</th>
                                </tr>
                            </thead>
                            <tbody>
                                {contributors.map(c => (
                                    <tr key={c.employeeId}>
                                        <td>
                                            <div className="font-semibold text-ink">{c.fullName}</div>
                                            <div className="text-xs font-mono text-muted-ink">
                                                {c.employeeCode} {c.designation ? `| ${c.designation}` : ''}
                                            </div>
                                        </td>
                                        <td>
                                            <div className="mb-1">{involvementBadge(c.involvement)}</div>
                                            <div className="text-xs text-ink-2">{c.assignedRole}</div>
                                        </td>
                                        <td className="text-right font-mono tabular-nums text-xs text-ink">
                                            {c.baseHours.toFixed(1)}h{' '}
                                            <span className="text-muted-ink">/ {c.allocatedHours}h</span>
                                        </td>
                                        <td className="text-right font-mono tabular-nums text-xs text-ink">
                                            {c.changeRequestHours.toFixed(1)}h
                                        </td>
                                        <td className="text-right font-mono tabular-nums font-medium text-ink">
                                            {formatCurrency(c.projectBasePay, 'INR', 0)}
                                        </td>
                                        <td>
                                            {c.assignmentId ? (
                                                <select
                                                    value={c.basePayoutStatus || 'PENDING'}
                                                    onChange={e =>
                                                        handleUpdateCoreStatus(
                                                            c.assignmentId!,
                                                            e.target.value as PayoutStatus,
                                                        )
                                                    }
                                                    className="erp-select text-xs py-1 px-2 w-auto"
                                                    aria-label={`Base payout status for ${c.fullName}`}
                                                >
                                                    {PAYOUT_STATUSES.map(st => (
                                                        <option key={st} value={st}>
                                                            {st}
                                                        </option>
                                                    ))}
                                                </select>
                                            ) : (
                                                <span className="text-xs text-muted-ink">N/A</span>
                                            )}
                                        </td>
                                        <td className="text-right font-mono tabular-nums">
                                            <div className="font-medium text-ink">
                                                {formatCurrency(c.lastMinuteChangePay, 'INR', 0)}
                                            </div>
                                            {c.changeBreakdown.length > 0 && (
                                                <div className="text-[11px] text-muted-ink">
                                                    {c.changeBreakdown.length} CR item(s)
                                                </div>
                                            )}
                                        </td>
                                        <td className="text-right font-mono tabular-nums font-bold text-ink">
                                            {formatCurrency(c.totalPaid, 'INR', 0)}
                                        </td>
                                        <td className="text-right">
                                            {c.assignmentId && (
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        setRemoveCoreTarget({
                                                            assignmentId: c.assignmentId!,
                                                            name: c.fullName,
                                                        })
                                                    }
                                                    className="p-1.5 rounded text-muted-ink hover:text-error hover:bg-paper-2"
                                                    title="Remove core assignment"
                                                >
                                                    <Trash2 className="w-4 h-4" />
                                                </button>
                                            )}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>

            {/* Last-Minute Client Changes & Differential Staffing */}
            <div className="erp-panel overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-b border-rule bg-paper-2/40">
                    <div className="flex items-center gap-2">
                        <GitPullRequest className="w-4 h-4 text-accent" />
                        <div>
                            <h2 className="text-sm font-semibold text-ink">
                                Last-Minute Change Requests & Differential Pay
                            </h2>
                            <p className="text-xs text-muted-ink">
                                Isolate client scope additions and compensate only the specialists executing each change.
                            </p>
                        </div>
                    </div>
                    <button type="button" onClick={() => setCrModalOpen(true)} className="erp-btn erp-btn-primary text-xs">
                        <Plus className="w-3.5 h-3.5" />
                        Log Change Request
                    </button>
                </div>

                {changeRequests.length === 0 ? (
                    <div className="p-8 text-center text-sm text-muted-ink">
                        No change requests logged on this project yet.
                    </div>
                ) : (
                    <div className="divide-y divide-rule">
                        {changeRequests.map(cr => (
                            <div key={cr.id} className="p-5 space-y-4">
                                <div className="flex flex-wrap items-start justify-between gap-3">
                                    <div className="space-y-1">
                                        <div className="flex flex-wrap items-center gap-2">
                                            <h3 className="text-sm font-semibold text-ink">{cr.title}</h3>
                                            <span
                                                className={`erp-chip ${
                                                    cr.isBillable ? 'erp-chip-success' : 'erp-chip-warning'
                                                }`}
                                            >
                                                {cr.isBillable ? 'Billable CR' : 'Unbilled Goodwill'}
                                            </span>
                                        </div>
                                        {cr.description && <p className="text-xs text-muted-ink">{cr.description}</p>}
                                        <div className="text-xs font-mono text-ink-2">
                                            Client Extra Fee:{' '}
                                            {cr.isBillable
                                                ? `${formatCurrency(cr.clientExtraFee, fin.currencyCode, 0)} -> ${formatCurrency(cr.extraRevenueBase, 'INR', 0)} locked`
                                                : 'INR 0 (internal absorption)'}
                                        </div>
                                    </div>

                                    <div className="flex items-center gap-2">
                                        <select
                                            value={cr.status}
                                            onChange={e =>
                                                handleCrStatusChange(cr.id, e.target.value as ChangeRequestStatus)
                                            }
                                            className="erp-select text-xs py-1 px-2 w-auto"
                                        >
                                            {CR_STATUSES.map(st => (
                                                <option key={st} value={st}>
                                                    {st}
                                                </option>
                                            ))}
                                        </select>
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setCrStaffModalTarget(cr);
                                                setCrPayModel('FLAT');
                                                setCrHours('0');
                                                setCrRateOrFlat('15000');
                                            }}
                                            className="erp-btn erp-btn-secondary text-xs"
                                        >
                                            <UserPlus className="w-3.5 h-3.5" />
                                            Assign Specialist
                                        </button>
                                    </div>
                                </div>

                                {cr.assignments.length > 0 ? (
                                    <div className="overflow-x-auto border border-rule rounded">
                                        <table className="erp-table">
                                            <thead>
                                                <tr>
                                                    <th>Assigned Employee</th>
                                                    <th>Pay Model</th>
                                                    <th className="text-right">Hours</th>
                                                    <th className="text-right">Rate / Flat Fee</th>
                                                    <th className="text-right">Extra Pay (INR)</th>
                                                    <th>Payout Status</th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {cr.assignments.map(a => (
                                                    <tr key={a.id}>
                                                        <td>
                                                            <div className="font-medium text-ink">
                                                                {a.employeeName}
                                                            </div>
                                                            <div className="text-[11px] font-mono text-muted-ink">
                                                                {a.employeeCode}
                                                            </div>
                                                        </td>
                                                        <td>
                                                            <span className="erp-chip erp-chip-neutral">
                                                                {a.payModel}
                                                            </span>
                                                        </td>
                                                        <td className="text-right font-mono tabular-nums text-xs">
                                                            {a.hoursWorked.toFixed(1)}h
                                                        </td>
                                                        <td className="text-right font-mono tabular-nums text-xs">
                                                            {formatCurrency(a.rateOrFlatFee, 'INR', 0)}
                                                        </td>
                                                        <td className="text-right font-mono tabular-nums font-semibold text-ink">
                                                            {formatCurrency(a.extraPayAmount, 'INR', 0)}
                                                        </td>
                                                        <td>
                                                            <select
                                                                value={a.payoutStatus}
                                                                onChange={e =>
                                                                    handleCrPayoutStatus(
                                                                        cr.id,
                                                                        a.id,
                                                                        e.target.value as PayoutStatus,
                                                                    )
                                                                }
                                                                className="erp-select text-xs py-1 px-2 w-auto"
                                                            >
                                                                {PAYOUT_STATUSES.map(st => (
                                                                    <option key={st} value={st}>
                                                                        {st}
                                                                    </option>
                                                                ))}
                                                            </select>
                                                        </td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                ) : (
                                    <div className="text-xs text-muted-ink bg-paper-2/50 p-3 rounded border border-dashed border-rule">
                                        No specialists assigned to this change request yet.
                                    </div>
                                )}
                            </div>
                        ))}
                    </div>
                )}
            </div>

            {/* Project Time Logs */}
            <div className="erp-panel overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-b border-rule bg-paper-2/40">
                    <div className="flex items-center gap-2">
                        <Clock className="w-4 h-4 text-accent" />
                        <h2 className="text-sm font-semibold text-ink">Project Time Logs (Baseline vs CR)</h2>
                    </div>
                    <div className="flex items-center gap-1.5">
                        {(['ALL', 'BASELINE', 'CHANGE_REQUEST'] as const).map(wt => (
                            <button
                                key={wt}
                                type="button"
                                onClick={() => setWorkTypeFilter(wt)}
                                className={`erp-btn text-xs px-3 py-1 ${
                                    workTypeFilter === wt ? 'erp-btn-primary' : 'erp-btn-secondary'
                                }`}
                            >
                                {wt === 'ALL' ? 'All Logs' : wt === 'BASELINE' ? 'Baseline' : 'Change Request'}
                            </button>
                        ))}
                    </div>
                </div>

                {filteredLogs.length === 0 ? (
                    <div className="p-8 text-center text-sm text-muted-ink">No time logs recorded for this filter.</div>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="erp-table">
                            <thead>
                                <tr>
                                    <th>Date</th>
                                    <th>Employee</th>
                                    <th>Work Stream</th>
                                    <th>Notes</th>
                                    <th className="text-right">Hours</th>
                                    <th className="text-right">Action</th>
                                </tr>
                            </thead>
                            <tbody>
                                {filteredLogs.map(log => (
                                    <tr key={log.id}>
                                        <td className="font-mono text-xs text-ink-2">{log.loggedDate}</td>
                                        <td>
                                            <div className="font-medium text-ink">{log.employeeName}</div>
                                            <div className="text-[11px] font-mono text-muted-ink">
                                                {log.employeeCode}
                                            </div>
                                        </td>
                                        <td>
                                            <span
                                                className={`erp-chip ${
                                                    log.workType === 'CHANGE_REQUEST'
                                                        ? 'erp-chip-warning'
                                                        : 'erp-chip-neutral'
                                                }`}
                                            >
                                                {log.workType}
                                            </span>
                                            {log.changeTitle && (
                                                <div className="text-[11px] text-muted-ink mt-0.5">
                                                    {log.changeTitle}
                                                </div>
                                            )}
                                        </td>
                                        <td className="text-xs text-ink-2 max-w-md">{log.notes || '-'}</td>
                                        <td className="text-right font-mono tabular-nums font-semibold text-ink">
                                            {log.hoursLogged.toFixed(2)}h
                                        </td>
                                        <td className="text-right">
                                            <button
                                                type="button"
                                                onClick={() => handleDeleteLog(log.id)}
                                                className="p-1.5 rounded text-muted-ink hover:text-error hover:bg-paper-2"
                                                title="Delete log"
                                            >
                                                <Trash2 className="w-4 h-4" />
                                            </button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>

            {/* Modal: Assign Core Member */}
            {coreModalOpen && (
                <div className="erp-modal-backdrop" role="dialog" aria-modal="true">
                    <div className="erp-modal max-w-md w-full">
                        <div className="flex items-center justify-between px-6 py-4 border-b border-rule">
                            <h3 className="text-base font-semibold text-ink">Assign Core Team Member</h3>
                            <button
                                type="button"
                                onClick={() => setCoreModalOpen(false)}
                                className="p-1 text-muted-ink hover:text-ink"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>
                        <form onSubmit={handleAddCoreMember} className="p-6 space-y-4">
                            <div>
                                <label className="block text-xs font-medium text-ink-2 mb-1">Employee</label>
                                <select
                                    required
                                    value={coreEmpId}
                                    onChange={e => setCoreEmpId(e.target.value)}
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
                            <div>
                                <label className="block text-xs font-medium text-ink-2 mb-1">Assigned Role</label>
                                <input
                                    type="text"
                                    required
                                    value={coreRole}
                                    onChange={e => setCoreRole(e.target.value)}
                                    placeholder="e.g. BIM_LEAD"
                                    className="erp-input"
                                />
                            </div>
                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-xs font-medium text-ink-2 mb-1">Allocated Hours</label>
                                    <input
                                        type="number"
                                        step="0.5"
                                        min="0"
                                        required
                                        value={coreHours}
                                        onChange={e => setCoreHours(e.target.value)}
                                        className="erp-input font-mono"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-medium text-ink-2 mb-1">
                                        Fixed Pay (INR)
                                    </label>
                                    <input
                                        type="number"
                                        step="1"
                                        min="0"
                                        required
                                        value={corePay}
                                        onChange={e => setCorePay(e.target.value)}
                                        className="erp-input font-mono"
                                    />
                                </div>
                            </div>
                            <div className="flex justify-end gap-3 pt-3 border-t border-rule">
                                <button
                                    type="button"
                                    onClick={() => setCoreModalOpen(false)}
                                    className="erp-btn erp-btn-secondary"
                                >
                                    Cancel
                                </button>
                                <button type="submit" disabled={submitting} className="erp-btn erp-btn-primary">
                                    {submitting ? 'Assigning...' : 'Save & Notify Employee'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Modal: Create Change Request */}
            {crModalOpen && (
                <div className="erp-modal-backdrop" role="dialog" aria-modal="true">
                    <div className="erp-modal max-w-md w-full">
                        <div className="flex items-center justify-between px-6 py-4 border-b border-rule">
                            <h3 className="text-base font-semibold text-ink">New Last-Minute Change Request</h3>
                            <button
                                type="button"
                                onClick={() => setCrModalOpen(false)}
                                className="p-1 text-muted-ink hover:text-ink"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>
                        <form onSubmit={handleCreateCr} className="p-6 space-y-4">
                            <div>
                                <label className="block text-xs font-medium text-ink-2 mb-1">
                                    Change Request Title <span className="text-error">*</span>
                                </label>
                                <input
                                    type="text"
                                    required
                                    value={crTitle}
                                    onChange={e => setCrTitle(e.target.value)}
                                    placeholder="e.g. Basement MEP Clash Rerouting"
                                    className="erp-input"
                                />
                            </div>
                            <div>
                                <label className="block text-xs font-medium text-ink-2 mb-1">Scope Description</label>
                                <textarea
                                    rows={2}
                                    value={crDescription}
                                    onChange={e => setCrDescription(e.target.value)}
                                    className="erp-input"
                                />
                            </div>
                            <label className="flex items-center gap-2 text-xs font-medium text-ink">
                                <input
                                    type="checkbox"
                                    checked={crBillable}
                                    onChange={e => setCrBillable(e.target.checked)}
                                />
                                Billable to client (otherwise recorded as unbilled goodwill)
                            </label>
                            {crBillable && (
                                <div>
                                    <label className="block text-xs font-medium text-ink-2 mb-1">
                                        Client Extra Fee ({fin.currencyCode})
                                    </label>
                                    <input
                                        type="number"
                                        step="0.01"
                                        min="0"
                                        value={crFee}
                                        onChange={e => setCrFee(e.target.value)}
                                        className="erp-input font-mono"
                                    />
                                    <p className="text-[11px] text-muted-ink mt-1">
                                        Converted at locked FX {fin.manualExchangeRate}:{' '}
                                        {formatCurrency((Number(crFee) || 0) * fin.manualExchangeRate, 'INR', 0)}
                                    </p>
                                </div>
                            )}
                            <div className="flex justify-end gap-3 pt-3 border-t border-rule">
                                <button
                                    type="button"
                                    onClick={() => setCrModalOpen(false)}
                                    className="erp-btn erp-btn-secondary"
                                >
                                    Cancel
                                </button>
                                <button type="submit" disabled={submitting} className="erp-btn erp-btn-primary">
                                    {submitting ? 'Saving...' : 'Create Change Request'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Modal: Assign Specialist to CR */}
            {crStaffModalTarget && (
                <div className="erp-modal-backdrop" role="dialog" aria-modal="true">
                    <div className="erp-modal max-w-md w-full">
                        <div className="flex items-center justify-between px-6 py-4 border-b border-rule">
                            <h3 className="text-base font-semibold text-ink">
                                Assign Specialist: {crStaffModalTarget.title}
                            </h3>
                            <button
                                type="button"
                                onClick={() => setCrStaffModalTarget(null)}
                                className="p-1 text-muted-ink hover:text-ink"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>
                        <form onSubmit={handleAssignCrEmployee} className="p-6 space-y-4">
                            <div>
                                <label className="block text-xs font-medium text-ink-2 mb-1">Employee</label>
                                <select
                                    required
                                    value={crEmpId}
                                    onChange={e => setCrEmpId(e.target.value)}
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
                            <div>
                                <label className="block text-xs font-medium text-ink-2 mb-1">Differential Pay Model</label>
                                <select
                                    value={crPayModel}
                                    onChange={e => setCrPayModel(e.target.value as PayModel)}
                                    className="erp-select"
                                >
                                    <option value="FLAT">FLAT (One-time extra fee in INR)</option>
                                    <option value="HOURLY">HOURLY (Hours x Rate in INR)</option>
                                </select>
                            </div>
                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-xs font-medium text-ink-2 mb-1">
                                        {crPayModel === 'HOURLY' ? 'Hours Worked' : 'Est. Hours'}
                                    </label>
                                    <input
                                        type="number"
                                        step="0.5"
                                        min="0"
                                        value={crHours}
                                        onChange={e => setCrHours(e.target.value)}
                                        className="erp-input font-mono"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-medium text-ink-2 mb-1">
                                        {crPayModel === 'HOURLY' ? 'Hourly Rate (INR)' : 'Flat Bonus (INR)'}
                                    </label>
                                    <input
                                        type="number"
                                        step="1"
                                        min="0"
                                        required
                                        value={crRateOrFlat}
                                        onChange={e => setCrRateOrFlat(e.target.value)}
                                        className="erp-input font-mono"
                                    />
                                </div>
                            </div>
                            <div className="text-xs font-mono bg-paper-2 p-3 rounded border border-rule">
                                Computed Extra Payout:{' '}
                                <strong>
                                    {formatCurrency(
                                        crPayModel === 'HOURLY'
                                            ? (Number(crHours) || 0) * (Number(crRateOrFlat) || 0)
                                            : Number(crRateOrFlat) || 0,
                                        'INR',
                                        2,
                                    )}
                                </strong>
                            </div>
                            <div className="flex justify-end gap-3 pt-3 border-t border-rule">
                                <button
                                    type="button"
                                    onClick={() => setCrStaffModalTarget(null)}
                                    className="erp-btn erp-btn-secondary"
                                >
                                    Cancel
                                </button>
                                <button type="submit" disabled={submitting} className="erp-btn erp-btn-primary">
                                    {submitting ? 'Assigning...' : 'Save Differential Pay'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            <ConfirmDialog
                isOpen={Boolean(removeCoreTarget)}
                title="Remove Core Member"
                message={`Remove ${removeCoreTarget?.name} from core project baseline? Existing time logs remain intact.`}
                confirmText="Remove Assignment"
                variant="danger"
                onConfirm={handleRemoveCore}
                onCancel={() => setRemoveCoreTarget(null)}
            />
        </div>
    );
};
