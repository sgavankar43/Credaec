import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import ProjectsHeader from '../../components/employee/projects/ProjectsHeader';
import FilterBar, { type ProjectStatusFilter } from '../../components/employee/projects/FilterBar';
import ProjectsGrid from '../../components/employee/projects/ProjectsGrid';
import EmptyState from '../../components/employee/projects/EmptyState';
import type { EmployeeProjectSummary } from '../../types/schema';
import { pmsService } from '../../services/pmsService';
import { useAuth } from '../../hooks/useAuth';
import { formatCurrency } from '../../lib/currency';

const MyProjectsPage: React.FC = () => {
    const navigate = useNavigate();
    const { user } = useAuth();
    const [searchQuery, setSearchQuery] = useState('');
    const [statusFilter, setStatusFilter] = useState<ProjectStatusFilter>('ALL');
    const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
    const [projects, setProjects] = useState<EmployeeProjectSummary[]>([]);

    const loadProjects = useCallback(async () => {
        if (!user) return;
        try {
            const data = await pmsService.listEmployeeProjects();
            setProjects(Array.isArray(data) ? data : []);
        } catch {
            setProjects([]);
        }
    }, [user]);

    useEffect(() => {
        void loadProjects();
    }, [loadProjects]);

    const filteredProjects = projects.filter(project => {
        const q = searchQuery.toLowerCase();
        const matchesSearch =
            project.title.toLowerCase().includes(q) ||
            project.projectCode.toLowerCase().includes(q) ||
            project.clientName.toLowerCase().includes(q);
        const matchesStatus = statusFilter === 'ALL' || project.status === statusFilter;
        return matchesSearch && matchesStatus;
    });

    const handleStartTimer = (projectId?: string) => {
        navigate('/employee/timer', { state: { projectId } });
    };

    const handleViewDetails = (projectId: string) => {
        navigate(`/employee/projects/${projectId}`);
    };

    return (
        <div className="erp-page">
            <ProjectsHeader onSearch={setSearchQuery} onStartTimer={() => handleStartTimer()} />

            <FilterBar
                currentFilter={statusFilter}
                onFilterChange={setStatusFilter}
                viewMode={viewMode}
                onViewModeChange={setViewMode}
            />

            {filteredProjects.length === 0 ? (
                <EmptyState onRefresh={loadProjects} />
            ) : viewMode === 'list' ? (
                <div className="erp-panel overflow-x-auto">
                    <table className="erp-table">
                        <thead>
                            <tr>
                                <th>Code &amp; Project</th>
                                <th>Client</th>
                                <th>Involvement</th>
                                <th className="text-right">Base Hrs</th>
                                <th className="text-right">CR Hrs</th>
                                <th className="text-right">My Compensation</th>
                            </tr>
                        </thead>
                        <tbody>
                            {filteredProjects.map(p => (
                                <tr
                                    key={p.id}
                                    onClick={() => handleViewDetails(p.id)}
                                    className="cursor-pointer hover:bg-paper-2/60 transition-colors"
                                >
                                    <td>
                                        <div className="text-xs font-mono text-accent">{p.projectCode}</div>
                                        <div className="font-semibold text-ink">{p.title}</div>
                                    </td>
                                    <td className="text-ink-2">{p.clientName}</td>
                                    <td>
                                        <span className="erp-chip erp-chip-neutral">{p.involvement}</span>
                                    </td>
                                    <td className="text-right font-mono">{p.baseHoursLogged.toFixed(1)}h</td>
                                    <td className="text-right font-mono">{p.crHoursLogged.toFixed(1)}h</td>
                                    <td className="text-right font-mono font-semibold text-success">
                                        {formatCurrency(p.totalCompensation, 'INR', 0)}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            ) : (
                <ProjectsGrid
                    projects={filteredProjects}
                    onStartTimer={handleStartTimer}
                    onViewDetails={handleViewDetails}
                />
            )}
        </div>
    );
};

export default MyProjectsPage;
