import React from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, Play, Bell } from 'lucide-react';
import { useAuth } from '../../../hooks/useAuth';
import { mockBackend } from '../../../services/mockBackend';

export const ProofPendingCard: React.FC = () => {
    const { user } = useAuth();

    const pendingEntries = React.useMemo(() => {
        if (!user) return [];
        const categories = mockBackend.getTaskCategories();
        const projects = mockBackend.getProjects();
        return mockBackend.getEntries(user.id)
            .filter(e => {
                const category = categories.find(c => c.id === e.categoryId);
                const needsProof = e.isBillable && (category?.isProofRequired || false) && !e.proofUrl;
                return needsProof;
            })
            .slice(0, 5)
            .map(e => {
                const project = projects.find(p => p.id === e.projectId);
                const category = categories.find(c => c.id === e.categoryId);
                return {
                    ...e,
                    projectName: project?.name || 'Unknown Project',
                    categoryName: category?.name || e.categoryId
                };
            });
    }, [user]);

    if (pendingEntries.length === 0) return null;

    return (
        <div className="bg-white rounded-xl shadow-sm border border-red-100 overflow-hidden mb-6">
            <div className="px-5 py-4 border-b border-red-50 bg-red-50/30 flex items-center justify-between">
                <h3 className="font-semibold text-red-900 flex items-center">
                    <AlertCircle className="h-4 w-4 mr-2 text-red-600" /> Proof Pending
                </h3>
                <span className="bg-red-100 text-red-700 text-xs font-bold px-2 py-0.5 rounded-full">{pendingEntries.length}</span>
            </div>
            <div className="divide-y divide-slate-50">
                {pendingEntries.map(entry => (
                    <div key={entry.id} className="p-4 hover:bg-red-50/10 transition-colors">
                        <div className="flex justify-between items-start mb-2">
                            <div>
                                <p className="text-sm font-medium text-slate-900">{entry.projectName}</p>
                                <p className="text-xs text-slate-500">{entry.categoryName} • {entry.date}</p>
                            </div>
                            <span className="text-xs font-mono font-medium text-slate-600">{formatMinutes(entry.durationMinutes)}</span>
                        </div>
                        <Link
                            to="/employee/timesheet"
                            className="block w-full text-center py-1.5 text-xs font-medium text-red-600 border border-red-200 rounded hover:bg-red-50 transition-colors"
                        >
                            Upload Proof
                        </Link>
                    </div>
                ))}
            </div>
        </div>
    );
};

export const MyProjectsCard: React.FC = () => {
    const { user } = useAuth();

    const projects = React.useMemo(() => {
        if (!user) return [];
        return mockBackend.getProjects().filter(p =>
            p.teamMembers?.some(m => m.userId === user.id)
        ).slice(0, 5);
    }, [user]);

    return (
        <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden mb-6">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
                <h3 className="font-semibold text-slate-900">My Projects</h3>
                <Link to="/employee/projects" className="text-xs text-blue-600 hover:underline">View All</Link>
            </div>
            <div className="divide-y divide-slate-50">
                {projects.length > 0 ? projects.map(p => (
                    <div key={p.id} className="p-4 flex items-center justify-between hover:bg-slate-50 transition-colors group">
                        <div className="flex-1 min-w-0 mr-3">
                            <p className="text-sm font-medium text-slate-900 truncate">{p.name}</p>
                            <p className="text-xs text-slate-500 truncate">{p.clientName}</p>
                        </div>
                        <Link
                            to="/employee/timer"
                            state={{ projectId: p.id }}
                            className="h-8 w-8 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center hover:bg-blue-600 hover:text-white transition-all shadow-sm"
                        >
                            <Play className="h-3.5 w-3.5 ml-0.5" />
                        </Link>
                    </div>
                )) : (
                    <div className="p-4 text-xs text-slate-500">
                        No assigned projects yet.
                    </div>
                )}
            </div>
        </div>
    );
};

export const NotificationsCard: React.FC = () => {
    const { user } = useAuth();

    const notifications = React.useMemo(() => {
        if (!user) return [];
        return mockBackend.getNotifications(user.id).slice(0, 5);
    }, [user]);

    return (
        <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
                <h3 className="font-semibold text-slate-900 flex items-center">
                    <Bell className="h-4 w-4 mr-2 text-slate-400" /> Notifications
                </h3>
            </div>
            <div className="p-4 space-y-4">
                {notifications.length > 0 ? notifications.map(n => (
                    <div key={n.id} className="flex space-x-3">
                        <div className={cn("h-2 w-2 mt-1.5 rounded-full flex-shrink-0", n.isRead ? "bg-slate-300" : "bg-blue-500")} />
                        <div>
                            <p className="text-xs text-slate-900 font-medium">{n.title}</p>
                            <p className="text-[10px] text-slate-500 mt-0.5">{n.message}</p>
                        </div>
                    </div>
                )) : (
                    <div className="text-xs text-slate-500">No notifications.</div>
                )}
            </div>
        </div>
    );
};

function formatMinutes(minutes: number) {
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    return `${h}h ${m}m`;
}

// Small cn helper so we don't need to import the full utils for one class
function cn(...classes: (string | false | undefined)[]) {
    return classes.filter(Boolean).join(' ');
}
