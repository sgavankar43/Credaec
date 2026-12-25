import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Briefcase, Building2, FileText, Search, User as UserIcon } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { apiClient } from '../../services/apiClient';
import { pmsService } from '../../services/pmsService';
import type { DirectoryUser } from '../../services/authService';
import type { Client } from '../../types/schema';
import { useAuth } from '../../hooks/useAuth';
import { useLanguage } from '../../hooks/useLanguage';

interface SearchResult {
    id: string;
    type: 'PAGE' | 'CLIENT' | 'PROJECT' | 'EMPLOYEE';
    title: string;
    subtitle?: string;
    path: string;
    icon?: React.ReactNode;
}

interface SearchProjectItem {
    id: string;
    projectCode?: string;
    title?: string;
    clientName?: string;
}

const typeLabel: Record<SearchResult['type'], string> = {
    PAGE: 'Page',
    CLIENT: 'Client',
    PROJECT: 'Project',
    EMPLOYEE: 'Employee',
};

const GlobalSearch: React.FC = () => {
    const navigate = useNavigate();
    const { t } = useLanguage();
    const { user } = useAuth();
    const isAdmin = user?.role === 'ADMIN';
    const [query, setQuery] = useState('');
    const [isOpen, setIsOpen] = useState(false);
    const [results, setResults] = useState<SearchResult[]>([]);
    const [selectedIndex, setSelectedIndex] = useState(0);
    const containerRef = useRef<HTMLDivElement>(null);
    const [projects, setProjects] = useState<SearchProjectItem[]>([]);
    const [clients, setClients] = useState<Client[]>([]);
    const [users, setUsers] = useState<DirectoryUser[]>([]);

    useEffect(() => {
        if (!user) return;
        const projReq = isAdmin
            ? apiClient.get<SearchProjectItem[]>('/projects')
            : apiClient.get<SearchProjectItem[]>('/projects?scope=employee');
        const clientReq = isAdmin ? pmsService.listClients() : Promise.resolve([]);
        const dirReq = isAdmin ? apiClient.get<DirectoryUser[]>('/users/directory') : Promise.resolve([]);

        Promise.all([projReq, clientReq, dirReq])
            .then(([p, c, u]) => {
                setProjects(Array.isArray(p) ? p : []);
                setClients(Array.isArray(c) ? c : []);
                setUsers(Array.isArray(u) ? u : []);
            })
            .catch(() => {});
    }, [user, isAdmin]);

    const staticPages = useMemo<SearchResult[]>(() => {
        if (!isAdmin) {
            return [
                { id: 'page_dashboard', type: 'PAGE', title: t('Dashboard', 'Dashboard'), path: '/employee/dashboard', icon: <FileText className="h-4 w-4" /> },
                { id: 'page_projects', type: 'PAGE', title: t('My Projects', 'My Projects'), path: '/employee/projects', icon: <Briefcase className="h-4 w-4" /> },
                { id: 'page_timer', type: 'PAGE', title: t('Live Timer', 'Live Timer'), path: '/employee/timer', icon: <FileText className="h-4 w-4" /> },
            ];
        }
        return [
            { id: 'page_dashboard', type: 'PAGE', title: t('Dashboard', 'Dashboard'), path: '/admin/dashboard', icon: <FileText className="h-4 w-4" /> },
            { id: 'page_clients', type: 'PAGE', title: t('Clients', 'Clients'), path: '/admin/clients', icon: <Building2 className="h-4 w-4" /> },
            { id: 'page_projects', type: 'PAGE', title: t('Projects', 'Projects'), path: '/admin/projects', icon: <Briefcase className="h-4 w-4" /> },
            { id: 'page_team', type: 'PAGE', title: t('Team & Onboarding', 'Team & Onboarding'), path: '/admin/team', icon: <UserIcon className="h-4 w-4" /> },
            { id: 'page_audits', type: 'PAGE', title: t('Audit Report', 'Audit Report'), path: '/admin/audits', icon: <FileText className="h-4 w-4" /> },
            { id: 'page_categories', type: 'PAGE', title: t('Task Categories', 'Task Categories'), path: '/admin/categories', icon: <FileText className="h-4 w-4" /> },
            { id: 'page_settings', type: 'PAGE', title: t('Settings', 'Settings'), path: '/admin/settings', icon: <FileText className="h-4 w-4" /> },
        ];
    }, [t, isAdmin]);

    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
                setIsOpen(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    useEffect(() => {
        if (!query.trim()) {
            setResults([]);
            return;
        }

        const q = query.toLowerCase();
        const newResults: SearchResult[] = [];

        newResults.push(...staticPages.filter(page => page.title.toLowerCase().includes(q)));

        if (isAdmin) {
            const matchedClients = clients
                .filter(
                    c =>
                        c.clientName.toLowerCase().includes(q) ||
                        (c.companyName || '').toLowerCase().includes(q) ||
                        (c.country || '').toLowerCase().includes(q),
                )
                .map(c => ({
                    id: c.id,
                    type: 'CLIENT' as const,
                    title: c.clientName,
                    subtitle: `${c.country} (${c.defaultCurrency})`,
                    path: `/admin/clients/${c.id}`,
                    icon: <Building2 className="h-4 w-4" />,
                }));
            newResults.push(...matchedClients);
        }

        const matchedProjects = projects
            .filter(
                p =>
                    (p.title || '').toLowerCase().includes(q) ||
                    (p.projectCode || '').toLowerCase().includes(q) ||
                    (p.clientName || '').toLowerCase().includes(q),
            )
            .map(p => ({
                id: p.id,
                type: 'PROJECT' as const,
                title: `${p.projectCode ? `${p.projectCode} - ` : ''}${p.title || p.id}`,
                subtitle: p.clientName,
                path: isAdmin ? `/admin/projects/${p.id}` : `/employee/projects/${p.id}`,
                icon: <Briefcase className="h-4 w-4" />,
            }));
        newResults.push(...matchedProjects);

        if (isAdmin) {
            const matchedEmployees = users
                .filter(
                    u =>
                        u.name.toLowerCase().includes(q) ||
                        (u.employeeCode || '').toLowerCase().includes(q) ||
                        (u.designation || '').toLowerCase().includes(q),
                )
                .map(u => ({
                    id: u.id,
                    type: 'EMPLOYEE' as const,
                    title: u.name,
                    subtitle: `${u.employeeCode || ''} ${u.designation || u.department || u.role}`.trim(),
                    path: '/admin/team',
                    icon: <UserIcon className="h-4 w-4" />,
                }));
            newResults.push(...matchedEmployees);
        }

        setResults(newResults.slice(0, 8));
        setSelectedIndex(0);
    }, [query, staticPages, clients, projects, users, isAdmin]);

    const handleSelect = (result: SearchResult) => {
        navigate(result.path);
        setIsOpen(false);
        setQuery('');
    };

    const handleKeyDown = (e: React.KeyboardEvent) => {
        if (e.key === 'ArrowDown') {
            e.preventDefault();
            setSelectedIndex(prev => (prev + 1) % Math.max(1, results.length));
        } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setSelectedIndex(prev => (prev - 1 + results.length) % Math.max(1, results.length));
        } else if (e.key === 'Enter' && results.length > 0) {
            e.preventDefault();
            handleSelect(results[selectedIndex]);
        } else if (e.key === 'Escape') {
            setIsOpen(false);
        }
    };

    return (
        <div ref={containerRef} className="relative w-full">
            <div className="relative flex items-center">
                <Search className="h-4 w-4 text-muted-ink absolute left-3 pointer-events-none" />
                <input
                    type="text"
                    value={query}
                    onChange={e => {
                        setQuery(e.target.value);
                        setIsOpen(true);
                    }}
                    onFocus={() => setIsOpen(true)}
                    onKeyDown={handleKeyDown}
                    placeholder="Search projects, clients, team…"
                    className="w-full h-9 pl-9 pr-3 text-sm bg-paper-2 border border-rule rounded-input text-ink placeholder:text-muted-ink focus:outline-none focus:border-accent"
                />
            </div>

            {isOpen && query.trim() && (
                <div className="absolute left-0 right-0 mt-1.5 bg-paper border border-rule rounded-card shadow-popover z-50 overflow-hidden">
                    {results.length === 0 ? (
                        <div className="px-4 py-3 text-xs text-muted-ink">No matching results found.</div>
                    ) : (
                        <ul className="divide-y divide-rule">
                            {results.map((result, idx) => (
                                <li key={`${result.type}-${result.id}`}>
                                    <button
                                        type="button"
                                        onClick={() => handleSelect(result)}
                                        className={`w-full px-4 py-2.5 text-left flex items-center justify-between gap-3 transition-colors ${
                                            idx === selectedIndex ? 'bg-accent-soft/60' : 'hover:bg-paper-2'
                                        }`}
                                    >
                                        <div className="flex items-center gap-2.5 min-w-0">
                                            <span className="text-muted-ink shrink-0">{result.icon}</span>
                                            <div className="min-w-0">
                                                <div className="text-sm font-medium text-ink truncate">
                                                    {result.title}
                                                </div>
                                                {result.subtitle && (
                                                    <div className="text-xs text-muted-ink truncate">
                                                        {result.subtitle}
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                        <div className="flex items-center gap-2 shrink-0">
                                            <span className="text-[11px] font-mono text-muted-ink">
                                                {typeLabel[result.type]}
                                            </span>
                                            <ArrowRight className="w-3.5 h-3.5 text-muted-ink" />
                                        </div>
                                    </button>
                                </li>
                            ))}
                        </ul>
                    )}
                </div>
            )}
        </div>
    );
};

export default GlobalSearch;
