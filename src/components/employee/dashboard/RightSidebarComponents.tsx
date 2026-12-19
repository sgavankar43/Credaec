import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, Play } from 'lucide-react';
import { cn } from '../../../lib/utils';
import { useAuth } from '../../../hooks/useAuth';
import { notificationService } from '../../../services/authService';
import { pmsService } from '../../../services/pmsService';
import { formatCurrency } from '../../../lib/currency';
import type { EmployeeProjectSummary, Notification } from '../../../types/schema';

export const MyProjectsCard: React.FC = () => {
    const { user } = useAuth();
    const [projects, setProjects] = useState<EmployeeProjectSummary[]>([]);

    useEffect(() => {
        if (!user) return;
        pmsService
            .listEmployeeProjects()
            .then(all => setProjects(Array.isArray(all) ? all.slice(0, 5) : []))
            .catch(() => setProjects([]));
    }, [user]);

    return (
        <div className="erp-panel overflow-hidden">
            <div className="px-5 py-4 border-b border-rule flex items-center justify-between">
                <h2 className="text-base font-semibold text-ink">My Projects</h2>
                <Link
                    to="/employee/projects"
                    className="text-xs font-medium text-accent hover:text-accent-hover transition-colors"
                >
                    View all
                </Link>
            </div>
            <div className="divide-y divide-rule">
                {projects.length > 0 ? (
                    projects.map(p => (
                        <div
                            key={p.id}
                            className="px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-paper-2 transition-colors"
                        >
                            <Link to={`/employee/projects/${p.id}`} className="flex-1 min-w-0 group">
                                <div className="flex items-center gap-2">
                                    <span className="text-[11px] font-mono text-accent">{p.projectCode}</span>
                                    <span className="text-[11px] text-muted-ink">{p.involvement}</span>
                                </div>
                                <p className="text-sm font-medium text-ink truncate group-hover:text-accent transition-colors">
                                    {p.title}
                                </p>
                                <p className="text-xs text-muted-ink truncate">
                                    {p.clientName} | {formatCurrency(p.totalCompensation, 'INR', 0)}
                                </p>
                            </Link>
                            <Link
                                to={`/employee/projects/${p.id}`}
                                aria-label={`Open ${p.title} workspace`}
                                className="h-8 w-8 rounded-input bg-accent-soft text-accent flex items-center justify-center hover:bg-accent hover:text-accent-foreground transition-colors shrink-0"
                            >
                                <Play className="h-3.5 w-3.5" />
                            </Link>
                        </div>
                    ))
                ) : (
                    <div className="p-5 text-xs text-muted-ink">No assigned projects yet.</div>
                )}
            </div>
        </div>
    );
};

export const NotificationsCard: React.FC = () => {
    const { user } = useAuth();
    const [notifications, setNotifications] = useState<Notification[]>([]);

    useEffect(() => {
        if (!user) return;
        notificationService
            .getAll()
            .then(data => setNotifications(Array.isArray(data) ? data.slice(0, 5) : []))
            .catch(() => {});
    }, [user]);

    const handleMarkRead = async (id: string) => {
        try {
            await notificationService.markRead(id);
            setNotifications(prev => prev.map(item => (item.id === id ? { ...item, isRead: true } : item)));
        } catch {
            // ignore non-critical mark-read errors
        }
    };

    return (
        <div className="erp-panel overflow-hidden">
            <div className="px-5 py-4 border-b border-rule flex items-center gap-2">
                <Bell className="h-4 w-4 text-muted-ink" />
                <h2 className="text-base font-semibold text-ink">Assignment Notifications</h2>
            </div>
            <div className="divide-y divide-rule">
                {notifications.length > 0 ? (
                    notifications.map(n => (
                        <button
                            key={n.id}
                            type="button"
                            onClick={() => !n.isRead && handleMarkRead(n.id)}
                            className={cn(
                                'w-full text-left px-5 py-3.5 transition-colors hover:bg-paper-2/60',
                                !n.isRead ? 'bg-accent-soft/35' : '',
                            )}
                        >
                            <div className="flex items-center justify-between gap-2">
                                <p className="text-xs text-ink font-medium">{n.title}</p>
                                {!n.isRead && (
                                    <span className="h-2 w-2 rounded-full bg-signal shrink-0" aria-label="Unread" />
                                )}
                            </div>
                            <p className="text-xs text-muted-ink mt-0.5">{n.message}</p>
                        </button>
                    ))
                ) : (
                    <div className="p-5 text-xs text-muted-ink">No notifications.</div>
                )}
            </div>
        </div>
    );
};

export default MyProjectsCard;
