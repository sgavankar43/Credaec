import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Bell, ChevronDown, Info, LogOut, Settings, Key, Menu } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { useNavigate } from 'react-router-dom';
import ProfileSettingsModal from './ProfileSettingsModal';
import ChangePasswordModal from '../auth/ChangePasswordModal';
import { useLanguage } from '../../hooks/useLanguage';
import GlobalSearch from './GlobalSearch';
import { notificationService } from '../../services/authService';
import type { Notification } from '../../types/schema';

interface HeaderProps {
    onMenuOpen?: () => void;
}

const Header: React.FC<HeaderProps> = ({ onMenuOpen }) => {
    const { user, logout } = useAuth();
    const navigate = useNavigate();
    const { t } = useLanguage();

    const [showNotifications, setShowNotifications] = useState(false);
    const [notifications, setNotifications] = useState<Notification[]>([]);
    const [loadingNotifications, setLoadingNotifications] = useState(false);

    const fetchNotifications = useCallback(() => {
        if (user) {
            notificationService.getAll()
                .then(setNotifications)
                .catch(() => {})
                .finally(() => setLoadingNotifications(false));
        }
    }, [user]);

    useEffect(() => {
        if (user) {
            setLoadingNotifications(true);
            fetchNotifications();
            const intervalId = setInterval(fetchNotifications, 30000);
            return () => clearInterval(intervalId);
        }
    }, [fetchNotifications, user]);

    const unreadCount = notifications.filter(n => !n.isRead).length;

    const [showProfileMenu, setShowProfileMenu] = useState(false);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [modalTab, setModalTab] = useState<'PROFILE' | 'SETTINGS'>('PROFILE');
    const [isChangePasswordOpen, setIsChangePasswordOpen] = useState(false);

    const notifRef = useRef<HTMLDivElement>(null);
    const profileRef = useRef<HTMLDivElement>(null);
    const showNotificationsRef = useRef(false);
    const showProfileMenuRef = useRef(false);

    useEffect(() => {
        showNotificationsRef.current = showNotifications;
        showProfileMenuRef.current = showProfileMenu;
    });

    useEffect(() => {
        const handler = (e: MouseEvent) => {
            if (showNotificationsRef.current && notifRef.current && !notifRef.current.contains(e.target as Node)) {
                setShowNotifications(false);
            }
            if (showProfileMenuRef.current && profileRef.current && !profileRef.current.contains(e.target as Node)) {
                setShowProfileMenu(false);
            }
        };
        document.addEventListener('mousedown', handler);
        return () => document.removeEventListener('mousedown', handler);
    }, []);

    const handleLogout = async () => {
        await logout();
        navigate('/login');
    };

    const handleMarkAllRead = async () => {
        try {
            await notificationService.markAllRead();
            setNotifications(notifications.map(n => ({ ...n, isRead: true })));
        } catch (err) {
            console.warn('Failed to mark notifications as read', err);
        }
    };

    const openProfile = () => {
        setModalTab('PROFILE');
        setIsModalOpen(true);
        setShowProfileMenu(false);
    };

    const openSettings = () => {
        setModalTab('SETTINGS');
        setIsModalOpen(true);
        setShowProfileMenu(false);
    };

    const openChangePassword = () => {
        setIsChangePasswordOpen(true);
        setShowProfileMenu(false);
    };

    const formatTime = (dateString: string) => {
        const date = new Date(dateString);
        const now = new Date();
        const diffMs = now.getTime() - date.getTime();
        const diffMins = Math.floor(diffMs / 60000);
        const diffHours = Math.floor(diffMs / 3600000);
        const diffDays = Math.floor(diffMs / 86400000);

        if (diffMins < 1) return 'Just now';
        if (diffMins < 60) return `${diffMins}m ago`;
        if (diffHours < 24) return `${diffHours}h ago`;
        if (diffDays < 7) return `${diffDays}d ago`;
        return date.toLocaleDateString();
    };

    return (
        <>
            <header className="h-14 bg-paper border-b border-rule flex items-center justify-between px-4 lg:px-6 sticky top-0 z-30 shrink-0 gap-4">
                <div className="flex items-center gap-3 min-w-0 flex-1">
                    {onMenuOpen && (
                        <button
                            type="button"
                            onClick={onMenuOpen}
                            aria-label="Open navigation"
                            className="lg:hidden p-2 rounded-input text-ink-2 hover:bg-paper-2 transition-colors"
                        >
                            <Menu className="h-5 w-5" />
                        </button>
                    )}
                    <GlobalSearch />
                </div>

                <div className="flex items-center gap-2 shrink-0">
                    <div ref={notifRef} className="relative">
                        <button
                            type="button"
                            onClick={() => setShowNotifications(!showNotifications)}
                            aria-label="View notifications"
                            className="relative p-2 rounded-input text-muted-ink hover:text-ink hover:bg-paper-2 transition-colors"
                        >
                            <Bell className="h-4 w-4" />
                            {unreadCount > 0 && (
                                <span className="absolute top-1.5 right-1.5 block h-2 w-2 rounded-full bg-signal ring-2 ring-paper" />
                            )}
                        </button>

                        {showNotifications && (
                            <div className="erp-popover absolute right-0 mt-2 w-80 py-1 z-50">
                                <div className="px-4 py-2.5 border-b border-rule flex justify-between items-center">
                                    <h3 className="text-sm font-semibold text-ink">Notifications</h3>
                                    {unreadCount > 0 && (
                                        <button
                                            type="button"
                                            onClick={handleMarkAllRead}
                                            className="text-xs font-medium text-accent hover:text-accent-hover transition-colors"
                                        >
                                            Mark all read
                                        </button>
                                    )}
                                </div>
                                <div className="max-h-96 overflow-y-auto">
                                    {loadingNotifications ? (
                                        <div className="px-4 py-8 text-center text-sm text-muted-ink">
                                            Loading…
                                        </div>
                                    ) : notifications.length === 0 ? (
                                        <div className="px-4 py-8 text-center text-sm text-muted-ink">
                                            No notifications yet.
                                        </div>
                                    ) : (
                                        notifications.map((notif) => (
                                            <div
                                                key={notif.id}
                                                className={`px-4 py-3 hover:bg-paper-2 border-b border-rule last:border-0 transition-colors ${!notif.isRead ? 'bg-accent-soft/50' : ''}`}
                                            >
                                                <div className="flex justify-between items-start gap-2">
                                                    <p className="text-sm font-medium text-ink">{notif.title}</p>
                                                    <span className="text-xs text-muted-ink shrink-0 num">{formatTime(notif.createdAt)}</span>
                                                </div>
                                                <p className="text-xs text-ink-2 mt-1">{notif.message}</p>
                                            </div>
                                        ))
                                    )}
                                </div>
                            </div>
                        )}
                    </div>

                    <div ref={profileRef} className="relative">
                        <button
                            type="button"
                            onClick={() => setShowProfileMenu(!showProfileMenu)}
                            className="flex items-center gap-2.5 hover:bg-paper-2 px-2 py-1 rounded-input transition-colors"
                        >
                            <div className="h-7 w-7 rounded-input bg-accent-soft text-accent flex items-center justify-center font-semibold text-xs shrink-0">
                                {user?.avatarInitials || 'GU'}
                            </div>
                            <div className="hidden md:flex flex-col text-left leading-tight">
                                <span className="text-sm font-medium text-ink">{user?.name || 'Guest User'}</span>
                                <span className="text-xs text-muted-ink">{user?.designation || user?.role || 'Visitor'}</span>
                            </div>
                            <ChevronDown className="h-4 w-4 text-muted-ink" />
                        </button>

                        {showProfileMenu && (
                            <div className="erp-popover absolute right-0 mt-2 w-56 py-1 z-50">
                                <div className="px-4 py-2.5 border-b border-rule">
                                    <p className="text-xs text-muted-ink">Signed in as</p>
                                    <p className="text-sm text-ink font-medium truncate">{user?.email}</p>
                                </div>
                                <div className="py-1">
                                    <button
                                        type="button"
                                        onClick={openProfile}
                                        className="w-full text-left px-4 py-2 text-sm text-ink-2 hover:bg-paper-2 hover:text-ink flex items-center gap-2.5 transition-colors"
                                    >
                                        <Info className="h-4 w-4 text-muted-ink" />
                                        <span>{t('My Profile', 'My Profile')}</span>
                                    </button>
                                    <button
                                        type="button"
                                        onClick={openChangePassword}
                                        className="w-full text-left px-4 py-2 text-sm text-ink-2 hover:bg-paper-2 hover:text-ink flex items-center gap-2.5 transition-colors"
                                    >
                                        <Key className="h-4 w-4 text-muted-ink" />
                                        <span>Change Password</span>
                                    </button>
                                    <button
                                        type="button"
                                        onClick={openSettings}
                                        className="w-full text-left px-4 py-2 text-sm text-ink-2 hover:bg-paper-2 hover:text-ink flex items-center gap-2.5 transition-colors"
                                    >
                                        <Settings className="h-4 w-4 text-muted-ink" />
                                        <span>{t('Preferences', 'Preferences')}</span>
                                    </button>
                                </div>
                                <div className="py-1 border-t border-rule">
                                    <button
                                        type="button"
                                        onClick={handleLogout}
                                        className="w-full text-left px-4 py-2 text-sm text-error hover:bg-error-soft flex items-center gap-2.5 transition-colors"
                                    >
                                        <LogOut className="h-4 w-4" />
                                        <span>{t('Sign out', 'Sign out')}</span>
                                    </button>
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            </header>

            <ProfileSettingsModal
                isOpen={isModalOpen}
                onClose={() => setIsModalOpen(false)}
                initialTab={modalTab}
            />

            <ChangePasswordModal
                isOpen={isChangePasswordOpen}
                onClose={() => setIsChangePasswordOpen(false)}
            />
        </>
    );
};

export default Header;
