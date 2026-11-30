import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Play, Bell } from 'lucide-react';
import { cn } from '../../../lib/utils';
import { useAuth } from '../../../hooks/useAuth';
import { apiClient } from '../../../services/apiClient';
import { notificationService, type Notification } from '../../../services/authService';
import type { Project } from '../../../types/schema';

export const MyProjectsCard: React.FC = () => {
    const { user } = useAuth();
    const [projects, setProjects] = useState<Project[]>([]);

    useEffect(() => {
        apiClient.get<Project[]>('/projects')
            .then(all => {
                if (!user) return [];
                return all.filter(p =>
                    p.teamMembers?.some(m => m.userId === user.id)
                ).slice(0, 5);
            })
            .then(setProjects)
            .catch(() => setProjects([]));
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
    const [notifications, setNotifications] = useState<Notification[]>([]);

    useEffect(() => {
        if (user) {
            notificationService.getAll()
                .then(data => setNotifications(data.slice(0, 5)))
                .catch(() => {});
        }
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

export default MyProjectsCard;
