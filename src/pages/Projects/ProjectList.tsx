import React, { useState, useEffect, useRef, useMemo } from 'react';
import { Plus, Search, Filter, Building2, Calendar, Clock, Pencil, ChevronDown, ArrowUpDown, FolderKanban } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { cn } from '../../lib/utils';
import { apiClient } from '../../services/apiClient';
import { useRefreshOnFocus } from '../../hooks/useRefreshOnFocus';
import { durationToSeconds } from '../../lib/duration';
import type { Project, ProjectPhase, TimeEntry, Client, User } from '../../types/schema';

const STATUS_OPTIONS = ['ALL', 'PLANNED', 'ACTIVE', 'ON_HOLD', 'COMPLETED', 'CANCELLED'] as const;
const PHASE_OPTIONS: ('ALL' | ProjectPhase)[] = ['ALL', 'SCHEMATIC_DESIGN', 'DESIGN_DEVELOPMENT', 'CONSTRUCTION_DOCS', 'BIDDING', 'CONSTRUCTION_ADMIN', 'POST_CONSTRUCTION'];

const PHASE_LABELS: Record<string, string> = {
    ALL: 'All Phases',
    SCHEMATIC_DESIGN: 'Schematic Design',
    DESIGN_DEVELOPMENT: 'Design Development',
    CONSTRUCTION_DOCS: 'Construction Docs',
    BIDDING: 'Bidding',
    CONSTRUCTION_ADMIN: 'Construction Admin',
    POST_CONSTRUCTION: 'Post Construction',
};

type StatusFilter = (typeof STATUS_OPTIONS)[number];
type PhaseFilter = (typeof PHASE_OPTIONS)[number];
type SortKey = 'name' | 'clientName' | 'status' | 'startDate' | 'progress' | 'loggedHours' | 'phase' | 'projectManagerName';

interface SortHeaderProps {
    label: string;
    sortKeyName: SortKey;
    activeSortKey: SortKey;
    onSort: (key: SortKey) => void;
    className?: string;
}

const SortHeader: React.FC<SortHeaderProps> = ({ label, sortKeyName, activeSortKey, onSort, className }) => (
    <th className={cn('px-6 py-4 cursor-pointer select-none hover:text-slate-700 transition-colors', className)} onClick={() => onSort(sortKeyName)}>
        <span className="inline-flex items-center gap-1">
            {label}
            <ArrowUpDown className={cn('h-3 w-3', activeSortKey === sortKeyName ? 'text-blue-600' : 'text-slate-300')} />
        </span>
    </th>
);

const ProjectListPage: React.FC = () => {
    const navigate = useNavigate();
    const [searchTerm, setSearchTerm] = useState('');
    const [clientFilter, setClientFilter] = useState<string>('ALL');
    const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
    const [phaseFilter, setPhaseFilter] = useState<PhaseFilter>('ALL');
    const [openDropdown, setOpenDropdown] = useState<'client' | 'status' | 'phase' | null>(null);
    const [sortKey, setSortKey] = useState<SortKey>('name');
    const [sortAsc, setSortAsc] = useState(true);

    const filterRef = useRef<HTMLDivElement>(null);
    const openDropdownRef = useRef<typeof openDropdown>(null);

    useEffect(() => {
        openDropdownRef.current = openDropdown;
    });

    const [projects, setProjects] = useState<Project[]>([]);
    const [entries, setEntries] = useState<TimeEntry[]>([]);
    const [clients, setClients] = useState<Client[]>([]);
    const [users, setUsers] = useState<User[]>([]);

    const loadData = () => {
        apiClient.get<Project[]>('/projects').then(setProjects).catch(() => {});
        apiClient.get<TimeEntry[]>('/entries').then(setEntries).catch(() => {});
        apiClient.get<Client[]>('/clients').then(setClients).catch(() => {});
        apiClient.get<User[]>('/users').then(setUsers).catch(() => {});
    };

    useEffect(() => {
        loadData();
    }, []);

    useRefreshOnFocus(loadData);

    useEffect(() => {
        const handler = (e: MouseEvent) => {
            if (openDropdownRef.current && filterRef.current && !filterRef.current.contains(e.target as Node)) {
                setOpenDropdown(null);
            }
        };
        document.addEventListener('mousedown', handler);
        return () => document.removeEventListener('mousedown', handler);
    }, []);

    const enrichedProjects = useMemo(() => {
        return projects.map(p => {
            const projectEntries = entries.filter(e => e.projectId === p.id);
            const totalSeconds = projectEntries.reduce((sum, e) => sum + durationToSeconds(e), 0);
            const totalHours = totalSeconds > 0
                ? totalSeconds / 3600
                : (p.usedHours || 0);
            const progress = p.estimatedHours ? Math.min(100, Math.round((totalHours / p.estimatedHours) * 100)) : 0;

            let projectManagerName = '';
            if (p.projectManagerId) {
                const pm = users.find(u => u.id === p.projectManagerId);
                projectManagerName = pm?.name || '';
            }
            if (!projectManagerName && p.teamMembers?.length) {
                const pmMember = p.teamMembers.find(m => m.role === 'PROJECT_MANAGER');
                if (pmMember) {
                    const pm = users.find(u => u.id === pmMember.userId);
                    projectManagerName = pm?.name || '';
                }
            }

            return {
                ...p,
                loggedHours: totalHours,
                progress,
                projectManagerName
            };
        });
    }, [projects, entries, users]);

    const filteredProjects = useMemo(() => {
        const term = searchTerm.toLowerCase();
        const list = enrichedProjects.filter(p =>
            (statusFilter === 'ALL' || p.status === statusFilter) &&
            (phaseFilter === 'ALL' || p.phase === phaseFilter) &&
            (clientFilter === 'ALL' || p.clientId === clientFilter) &&
            (p.name.toLowerCase().includes(term) ||
                (p.clientName || '').toLowerCase().includes(term) ||
                (p.code || '').toLowerCase().includes(term))
        );

        list.sort((a, b) => {
            let cmp = 0;
            switch (sortKey) {
                case 'name': cmp = a.name.localeCompare(b.name); break;
                case 'clientName': cmp = a.clientName.localeCompare(b.clientName); break;
                case 'status': cmp = a.status.localeCompare(b.status); break;
                case 'startDate': cmp = (a.startDate || '').localeCompare(b.startDate || ''); break;
                case 'progress': cmp = a.progress - b.progress; break;
                case 'loggedHours': cmp = a.loggedHours - b.loggedHours; break;
                case 'phase': cmp = (a.phase || '').localeCompare(b.phase || ''); break;
                case 'projectManagerName': cmp = (a.projectManagerName || '').localeCompare(b.projectManagerName || ''); break;
            }
            return sortAsc ? cmp : -cmp;
        });

        return list;
    }, [enrichedProjects, searchTerm, clientFilter, statusFilter, phaseFilter, sortKey, sortAsc]);

    const activeFilterCount = (clientFilter !== 'ALL' ? 1 : 0) + (statusFilter !== 'ALL' ? 1 : 0) + (phaseFilter !== 'ALL' ? 1 : 0);

    const clearFilters = () => {
        setClientFilter('ALL');
        setStatusFilter('ALL');
        setPhaseFilter('ALL');
        setSearchTerm('');
    };

    const toggleSort = (key: SortKey) => {
        if (sortKey === key) {
            setSortAsc(!sortAsc);
        } else {
            setSortKey(key);
            setSortAsc(true);
        }
    };

    const getStatusBadge = (status: Project['status']) => {
        const styles: Record<string, string> = {
            ACTIVE: 'bg-emerald-50 text-emerald-700 border-emerald-100',
            PLANNED: 'bg-blue-50 text-blue-700 border-blue-100',
            ON_HOLD: 'bg-amber-50 text-amber-700 border-amber-100',
            COMPLETED: 'bg-slate-100 text-slate-600 border-slate-200',
            CANCELLED: 'bg-red-50 text-red-700 border-red-100',
        };
        return (
            <span className={cn(
                'inline-flex items-center px-2 py-1 rounded-full text-xs font-semibold border',
                styles[status] || 'bg-slate-100 text-slate-600 border-slate-200'
            )}>
                {status.replace(/_/g, ' ')}
            </span>
        );
    };

    const getPhaseBadge = (phase?: ProjectPhase) => {
        if (!phase) return <span className="text-slate-400 text-xs">—</span>;
        const styles: Record<string, string> = {
            SCHEMATIC_DESIGN: 'bg-sky-50 text-sky-700 border-sky-100',
            DESIGN_DEVELOPMENT: 'bg-blue-50 text-blue-700 border-blue-100',
            CONSTRUCTION_DOCS: 'bg-violet-50 text-violet-700 border-violet-100',
            BIDDING: 'bg-amber-50 text-amber-700 border-amber-100',
            CONSTRUCTION_ADMIN: 'bg-orange-50 text-orange-700 border-orange-100',
            POST_CONSTRUCTION: 'bg-slate-100 text-slate-600 border-slate-200',
        };
        return (
            <span className={cn(
                'inline-flex items-center px-2 py-1 rounded text-xs font-medium border',
                styles[phase] || 'bg-slate-100 text-slate-600 border-slate-200'
            )}>
                {PHASE_LABELS[phase] || phase.replace(/_/g, ' ')}
            </span>
        );
    };

    const renderDropdown = (
        kind: 'client' | 'status' | 'phase',
        label: string,
        value: string,
        options: { value: string; label: string }[],
        onSelect: (v: string) => void
    ) => (
        <div className="relative">
            <button
                onClick={() => setOpenDropdown(openDropdown === kind ? null : kind)}
                className={cn(
                    "flex items-center gap-2 px-3 py-2 bg-white border rounded-lg hover:bg-slate-50 transition-colors text-sm font-medium",
                    value !== 'ALL' ? "border-blue-300 text-blue-700" : "border-slate-200 text-slate-700"
                )}
            >
                <span className="text-slate-400">{label}:</span>
                <span>{options.find(o => o.value === value)?.label || 'All'}</span>
                <ChevronDown className={cn("h-3.5 w-3.5 text-slate-400 transition-transform", openDropdown === kind && "rotate-180")} />
            </button>
            {openDropdown === kind && (
                <div className="absolute left-0 top-11 w-52 bg-white rounded-lg shadow-lg border border-slate-200 py-1 z-20 max-h-64 overflow-y-auto">
                    {options.map(o => (
                        <button
                            key={o.value}
                            onClick={() => { onSelect(o.value); setOpenDropdown(null); }}
                            className={cn(
                                "w-full text-left px-4 py-2 text-sm hover:bg-slate-50",
                                value === o.value ? 'text-blue-600 font-medium' : 'text-slate-700'
                            )}
                        >
                            {o.label}
                        </button>
                    ))}
                </div>
            )}
        </div>
    );

    return (
        <div className="max-w-[1600px] mx-auto p-8 animate-in fade-in duration-500">

            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
                <div>
                    <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Projects</h1>
                    <p className="text-slate-500 text-sm mt-1">Manage ongoing and completed projects</p>
                </div>
                <button
                    onClick={() => navigate('/admin/projects/new')}
                    className="flex items-center gap-2 px-4 py-2.5 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors text-sm font-medium shadow-sm"
                >
                    <Plus className="w-4 h-4" />
                    New Project
                </button>
            </div>

            {/* Filters */}
            <div ref={filterRef} className="bg-white rounded-t-xl border border-slate-200 border-b-0 p-4 flex flex-col lg:flex-row lg:items-center gap-3 justify-between">
                <div className="relative max-w-sm w-full">
                    <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                    <input
                        type="text"
                        placeholder="Search by name, client, or code..."
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="w-full pl-9 pr-4 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                    />
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    <div className="flex items-center gap-1.5 text-slate-400 mr-1">
                        <Filter className="h-4 w-4" />
                    </div>
                    {renderDropdown('client', 'Client', clientFilter,
                        [{ value: 'ALL', label: 'All Clients' }, ...clients.map(c => ({ value: c.id, label: c.name }))],
                        setClientFilter
                    )}
                    {renderDropdown('status', 'Status', statusFilter,
                        STATUS_OPTIONS.map(s => ({ value: s, label: s === 'ALL' ? 'All Statuses' : s.replace(/_/g, ' ') })),
                        (v) => setStatusFilter(v as StatusFilter)
                    )}
                    {renderDropdown('phase', 'Phase', phaseFilter,
                        PHASE_OPTIONS.map(p => ({ value: p, label: PHASE_LABELS[p] || p })),
                        (v) => setPhaseFilter(v as PhaseFilter)
                    )}
                    {activeFilterCount > 0 && (
                        <button
                            onClick={clearFilters}
                            className="px-3 py-2 text-sm font-medium text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                        >
                            Clear ({activeFilterCount})
                        </button>
                    )}
                </div>
            </div>

            {/* Table */}
            <div className="bg-white border border-slate-200 rounded-b-xl overflow-hidden shadow-sm">
                <div className="overflow-x-auto">
                    <table className="w-full text-sm text-left">
                        <thead className="bg-slate-50 text-slate-500 font-medium border-b border-slate-200">
                            <tr>
                                <SortHeader label="Project" sortKeyName="name" activeSortKey={sortKey} onSort={toggleSort} />
                                <SortHeader label="Client" sortKeyName="clientName" activeSortKey={sortKey} onSort={toggleSort} />
                                <SortHeader label="Project Manager" sortKeyName="projectManagerName" activeSortKey={sortKey} onSort={toggleSort} />
                                <SortHeader label="Phase" sortKeyName="phase" activeSortKey={sortKey} onSort={toggleSort} />
                                <SortHeader label="Status" sortKeyName="status" activeSortKey={sortKey} onSort={toggleSort} />
                                <th className="px-6 py-4">Timeline</th>
                                <SortHeader label="Progress" sortKeyName="progress" activeSortKey={sortKey} onSort={toggleSort} />
                                <SortHeader label="Hours" sortKeyName="loggedHours" activeSortKey={sortKey} onSort={toggleSort} />
                                <th className="px-6 py-4 text-right">Actions</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {filteredProjects.length === 0 && (
                                <tr>
                                    <td colSpan={9} className="px-6 py-12 text-center text-slate-500">
                                        <FolderKanban className="h-8 w-8 mx-auto mb-3 text-slate-300" />
                                        No projects match your search or filters.
                                    </td>
                                </tr>
                            )}
                            {filteredProjects.map((project) => (
                                <tr key={project.id} className="hover:bg-slate-50/50 transition-colors group">
                                    <td className="px-6 py-4">
                                        <div className="flex items-center gap-3">
                                            <div className="h-9 w-9 rounded-lg bg-blue-50 flex items-center justify-center text-blue-600 border border-blue-100 shrink-0">
                                                <Building2 className="w-4 h-4" />
                                            </div>
                                            <div>
                                                <div className="font-semibold text-slate-900">{project.name}</div>
                                                {project.code && (
                                                    <div className="text-slate-400 text-xs mt-0.5">{project.code}</div>
                                                )}
                                            </div>
                                        </div>
                                    </td>
                                    <td className="px-6 py-4 text-slate-600 font-medium">{project.clientName}</td>
                                    <td className="px-6 py-4 text-slate-600">{project.projectManagerName || '—'}</td>
                                    <td className="px-6 py-4">{getPhaseBadge(project.phase)}</td>
                                    <td className="px-6 py-4">{getStatusBadge(project.status)}</td>
                                    <td className="px-6 py-4">
                                        <div className="flex items-center gap-1.5 text-slate-500 text-xs">
                                            <Calendar className="h-3.5 w-3.5 text-slate-400" />
                                            <span>{project.startDate || '—'}</span>
                                        </div>
                                    </td>
                                    <td className="px-6 py-4">
                                        <div className="flex items-center gap-2">
                                            <div className="w-20 bg-slate-100 h-1.5 rounded-full overflow-hidden">
                                                <div
                                                    className={cn(
                                                        "h-full rounded-full",
                                                        project.progress >= 90 ? "bg-emerald-500" : "bg-blue-600"
                                                    )}
                                                    style={{ width: `${project.progress}%` }}
                                                />
                                            </div>
                                            <span className="text-xs font-medium text-slate-600 w-8">{project.progress}%</span>
                                        </div>
                                    </td>
                                    <td className="px-6 py-4">
                                        <div className="flex items-center gap-1.5 text-xs">
                                            <Clock className="h-3.5 w-3.5 text-slate-400" />
                                            <span className={cn(
                                                "font-medium",
                                                project.loggedHours > project.estimatedHours ? "text-red-600" :
                                                project.loggedHours > project.estimatedHours * 0.8 ? "text-amber-600" :
                                                "text-slate-700"
                                            )}>
                                                {project.loggedHours.toFixed(2)}h
                                            </span>
                                            <span className="text-slate-400">/ {project.estimatedHours || 0}h</span>
                                        </div>
                                    </td>
                                    <td className="px-6 py-4 text-right">
                                        <button
                                            onClick={() => navigate(`/admin/projects/${project.id}/edit`)}
                                            className="p-2 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                                            title="Edit project"
                                        >
                                            <Pencil className="w-4 h-4" />
                                        </button>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>

                {/* Footer summary */}
                <div className="px-6 py-3 border-t border-slate-200 bg-slate-50/50 text-xs text-slate-500 flex justify-between items-center">
                    <span>{filteredProjects.length} project{filteredProjects.length !== 1 ? 's' : ''} shown</span>
                    <span>{projects.length} total</span>
                </div>
            </div>
        </div>
    );
};

export default ProjectListPage;
