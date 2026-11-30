import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Bell, ChevronDown, Info, LogOut, Settings, Key } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { useNavigate } from 'react-router-dom';
import ProfileSettingsModal from './ProfileSettingsModal';
import ChangePasswordModal from '../auth/ChangePasswordModal';
import { useLanguage } from '../../hooks/useLanguage';
import GlobalSearch from './GlobalSearch';
import { notificationService, type Notification } from '../../services/authService';

const Header: React.FC = () => {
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
    }, [fetchNotifications]);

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
            <header className="h-16 bg-white border-b border-gray-200 flex items-center justify-between px-6 sticky top-0 z-50 sticky-header-shadow">
                <GlobalSearch />

                <div className="flex items-center space-x-4">
                    <div ref={notifRef} className="relative">
                        <button
                            onClick={() => setShowNotifications(!showNotifications)}
                            className="relative p-2 rounded-full text-gray-400 hover:text-gray-500 hover:bg-gray-100 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500"
                        >
                            <span className="sr-only">View notifications</span>
                            <Bell className="h-5 w-5" />
                            {unreadCount > 0 && (
                                <span className="absolute top-1.5 right-1.5 block h-2 w-2 rounded-full bg-red-500 ring-2 ring-white" />
                            )}
                        </button>

                        {showNotifications && (
                            <div className="absolute right-0 mt-2 w-80 bg-white rounded-lg shadow-lg ring-1 ring-black ring-opacity-5 py-1 z-50">
                                <div className="px-4 py-3 border-b border-gray-100 flex justify-between items-center">
                                    <h3 className="text-sm font-semibold text-gray-900">Notifications</h3>
                                    {unreadCount > 0 && (
                                        <button
                                            onClick={handleMarkAllRead}
                                            className="text-xs text-blue-600 hover:text-blue-500"
                                        >
                                            Mark all read
                                        </button>
                                    )}
                                </div>
                                <div className="max-h-96 overflow-y-auto">
                                    {loadingNotifications ? (
                                        <div className="px-4 py-8 text-center text-sm text-gray-500">
                                            Loading...
                                        </div>
                                    ) : notifications.length === 0 ? (
                                        <div className="px-4 py-8 text-center text-sm text-gray-500">
                                            No notifications yet
                                        </div>
                                    ) : (
                                        notifications.map((notif) => (
                                            <div
                                                key={notif.id}
                                                className={`px-4 py-3 hover:bg-gray-50 border-b border-gray-50 last:border-0 ${!notif.isRead ? 'bg-blue-50/30' : ''}`}
                                            >
                                                <div className="flex justify-between items-start">
                                                    <p className="text-sm font-medium text-gray-900">{notif.title}</p>
                                                    <span className="text-xs text-gray-400">{formatTime(notif.createdAt)}</span>
                                                </div>
                                                <p className="text-xs text-gray-600 mt-1">{notif.message}</p>
                                            </div>
                                        ))
                                    )}
                                </div>
                            </div>
                        )}
                    </div>

                    <div ref={profileRef} className="relative">
                        <button
                            onClick={() => setShowProfileMenu(!showProfileMenu)}
                            className="flex items-center space-x-3 focus:outline-none hover:bg-gray-50 p-1.5 rounded-lg transition-colors"
                        >
                            <div className="h-8 w-8 rounded-full bg-blue-100 flex items-center justify-center text-blue-600 font-bold text-sm">
                                {user?.avatarInitials || 'GU'}
                            </div>
                            <div className="hidden md:flex flex-col text-left">
                                <span className="text-sm font-medium text-gray-700">{user?.name || 'Guest User'}</span>
                                <span className="text-xs text-gray-500">{user?.designation || user?.role || 'Visitor'}</span>
                            </div>
                            <ChevronDown className="h-4 w-4 text-gray-400" />
                        </button>

                        {showProfileMenu && (
                            <div className="absolute right-0 mt-2 w-56 bg-white rounded-lg shadow-lg ring-1 ring-black ring-opacity-5 py-1 z-50 animate-in fade-in slide-in-from-top-2 duration-150">
                                <div className="px-4 py-3 border-b border-gray-100">
                                    <p className="text-sm text-gray-900 font-medium">Signed in as</p>
                                    <p className="text-sm text-gray-500 truncate">{user?.email}</p>
                                </div>
                                <div className="py-1">
                                    <button
                                        onClick={openProfile}
                                        className="w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-100 flex items-center"
                                    >
                                        <span className="mr-3 text-gray-400"><Info className="h-4 w-4" /></span> {t('My Profile', 'My Profile')}
                                    </button>
                                    <button
                                        onClick={openChangePassword}
                                        className="w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-100 flex items-center"
                                    >
                                        <span className="mr-3 text-gray-400"><Key className="h-4 w-4" /></span> Change Password
                                    </button>
                                    <button
                                        onClick={openSettings}
                                        className="w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-100 flex items-center"
                                    >
                                        <span className="mr-3 text-gray-400"><Settings className="h-4 w-4" /></span> {t('Preferences', 'Preferences')}
                                    </button>
                                </div>
                                <div className="py-1 border-t border-gray-100">
                                    <button
                                        onClick={handleLogout}
                                        className="w-full text-left px-4 py-2 text-sm text-red-600 hover:bg-red-50 flex items-center"
                                    >
                                        <span className="mr-3 text-red-400"><LogOut className="h-4 w-4" /></span> {t('Sign out', 'Sign out')}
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
