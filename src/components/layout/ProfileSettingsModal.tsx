import React, { useEffect, useState } from 'react';
import ReactDOM from 'react-dom';
import { X, User, Settings, Mail, Shield, BadgeCheck, Globe, Bell } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { useLanguage } from '../../hooks/useLanguage';
import { useToast } from '../../hooks/useToast';
import { apiClient } from '../../services/apiClient';
import type { Language } from '../../context/LanguageContext';

interface ProfileSettingsModalProps {
    isOpen: boolean;
    onClose: () => void;
    initialTab?: 'PROFILE' | 'SETTINGS';
}

const ProfileSettingsModal: React.FC<ProfileSettingsModalProps> = ({ isOpen, onClose, initialTab = 'PROFILE' }) => {
    const { user } = useAuth();
    const { language, setLanguage, t } = useLanguage();
    const [activeTab, setActiveTab] = useState<'PROFILE' | 'SETTINGS'>(initialTab);

    const [emailNotifs, setEmailNotifs] = useState(true);
    const [saving, setSaving] = useState(false);
    const { success: toastSuccess, error: toastError } = useToast();

    useEffect(() => {
        if (!isOpen) return;
        setActiveTab(initialTab);
        apiClient.get<{ emailPrefs?: { taskAssign?: boolean; taskUpdate?: boolean; approval?: boolean } }>('/auth/me')
            .then(me => {
                const prefs = me.emailPrefs;
                if (prefs) setEmailNotifs(!!(prefs.taskAssign || prefs.taskUpdate || prefs.approval));
            })
            .catch(() => {});
    }, [isOpen, initialTab]);

    const handleSave = async () => {
        setSaving(true);
        try {
            await apiClient.put('/auth/preferences', {
                taskAssign: emailNotifs,
                taskUpdate: emailNotifs,
                approval: emailNotifs,
            });
            toastSuccess('Settings Saved!');
            onClose();
        } catch {
            toastError('Could not save your notification settings.');
        } finally {
            setSaving(false);
        }
    };

    if (!isOpen) return null;

    return ReactDOM.createPortal(
        <div className="erp-modal-backdrop font-sans text-ink">
            <div className="fixed inset-0" onClick={onClose} />

            <div className="erp-panel relative z-10 w-full max-w-2xl overflow-hidden shadow-popover">
                <div className="flex border-b border-rule relative">
                    <button
                        type="button"
                        onClick={() => setActiveTab('PROFILE')}
                        className={`flex-1 py-3.5 text-sm font-medium text-center transition-colors border-b-2 ${
                            activeTab === 'PROFILE'
                                ? 'text-accent border-accent bg-accent-soft/40'
                                : 'text-muted-ink border-transparent hover:text-ink hover:bg-paper-2'
                        }`}
                    >
                        <div className="flex items-center justify-center gap-2">
                            <User className="h-4 w-4" />
                            <span>{t('My Profile', 'My Profile')}</span>
                        </div>
                    </button>
                    <button
                        type="button"
                        onClick={() => setActiveTab('SETTINGS')}
                        className={`flex-1 py-3.5 text-sm font-medium text-center transition-colors border-b-2 ${
                            activeTab === 'SETTINGS'
                                ? 'text-accent border-accent bg-accent-soft/40'
                                : 'text-muted-ink border-transparent hover:text-ink hover:bg-paper-2'
                        }`}
                    >
                        <div className="flex items-center justify-center gap-2">
                            <Settings className="h-4 w-4" />
                            <span>{t('Preferences', 'Preferences')}</span>
                        </div>
                    </button>

                    <button
                        type="button"
                        onClick={onClose}
                        aria-label="Close modal"
                        className="absolute top-3 right-3 p-1.5 rounded-input hover:bg-paper-2 text-muted-ink hover:text-ink transition-colors"
                    >
                        <X className="h-4 w-4" />
                    </button>
                </div>

                <div className="p-6 lg:p-8 min-h-[380px]">
                    {activeTab === 'PROFILE' ? (
                        <div className="space-y-6">
                            <div className="flex items-center gap-5">
                                <div className="h-16 w-16 rounded-card bg-accent text-accent-foreground flex items-center justify-center text-xl font-semibold shrink-0">
                                    {user?.avatarInitials}
                                </div>
                                <div className="min-w-0">
                                    <h2 className="text-xl font-semibold text-ink">{user?.name}</h2>
                                    <p className="text-sm text-muted-ink">{user?.designation}</p>
                                    <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-success-soft text-success mt-2">
                                        Active Employee
                                    </span>
                                </div>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-5 erp-well p-5 border border-rule">
                                <div className="space-y-1">
                                    <span className="text-xs font-medium text-muted-ink flex items-center gap-1.5">
                                        <Mail className="h-3.5 w-3.5" /> Email address
                                    </span>
                                    <p className="text-sm font-medium text-ink">{user?.email}</p>
                                </div>
                                <div className="space-y-1">
                                    <span className="text-xs font-medium text-muted-ink flex items-center gap-1.5">
                                        <Shield className="h-3.5 w-3.5" /> Role access
                                    </span>
                                    <p className="text-sm font-medium text-ink">
                                        {user?.role === 'ADMIN' ? 'Full Administrator Access' : 'Standard Employee Access'}
                                    </p>
                                </div>
                                <div className="space-y-1">
                                    <span className="text-xs font-medium text-muted-ink flex items-center gap-1.5">
                                        <BadgeCheck className="h-3.5 w-3.5" /> Department
                                    </span>
                                    <p className="text-sm font-medium text-ink">{user?.department || 'Not assigned'}</p>
                                </div>
                                <div className="space-y-1">
                                    <span className="text-xs font-medium text-muted-ink flex items-center gap-1.5">
                                        <BadgeCheck className="h-3.5 w-3.5" /> Employee ID
                                    </span>
                                    <p className="text-sm font-medium text-ink font-mono">{user?.id}</p>
                                </div>
                            </div>
                        </div>
                    ) : (
                        <div className="space-y-5">
                            <h3 className="text-base font-semibold text-ink">Application Settings</h3>
                            <div className="space-y-3">
                                <div className="flex items-center justify-between p-4 rounded-card border border-rule hover:bg-paper-2 transition-colors">
                                    <div className="flex items-center gap-3">
                                        <div className="p-2 bg-accent-soft rounded-input text-accent">
                                            <Bell className="h-4 w-4" />
                                        </div>
                                        <div>
                                            <p className="text-sm font-medium text-ink">Email Notifications</p>
                                            <p className="text-xs text-muted-ink">Receive weekly summaries and alerts</p>
                                        </div>
                                    </div>
                                    <label className="relative inline-flex items-center cursor-pointer">
                                        <input
                                            type="checkbox"
                                            checked={emailNotifs}
                                            onChange={() => setEmailNotifs(!emailNotifs)}
                                            className="sr-only peer"
                                        />
                                        <div className="w-10 h-5 bg-rule-2 peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-focus rounded-full peer peer-checked:after:translate-x-5 after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-paper after:rounded-full after:h-4 after:w-4 after:transition-transform peer-checked:bg-accent" />
                                    </label>
                                </div>

                                <div className="flex items-center justify-between p-4 rounded-card border border-rule hover:bg-paper-2 transition-colors gap-4">
                                    <div className="flex items-center gap-3">
                                        <div className="p-2 bg-success-soft rounded-input text-success">
                                            <Globe className="h-4 w-4" />
                                        </div>
                                        <div>
                                            <p className="text-sm font-medium text-ink">Language</p>
                                            <p className="text-xs text-muted-ink">Select your preferred system language</p>
                                        </div>
                                    </div>
                                    <select
                                        aria-label="System language"
                                        value={language}
                                        onChange={(e) => setLanguage(e.target.value as Language)}
                                        className="erp-select w-40"
                                    >
                                        <option>English (US)</option>
                                        <option>Spanish</option>
                                        <option>French</option>
                                        <option>German</option>
                                    </select>
                                </div>
                            </div>
                        </div>
                    )}
                </div>

                <div className="bg-paper-2 px-6 py-4 border-t border-rule flex justify-end gap-3">
                    <button
                        type="button"
                        onClick={onClose}
                        className="erp-btn erp-btn-secondary"
                    >
                        Close
                    </button>
                    {activeTab === 'SETTINGS' && (
                        <button
                            type="button"
                            className="erp-btn erp-btn-primary"
                            onClick={handleSave}
                            disabled={saving}
                        >
                            {saving ? 'Saving…' : 'Save Changes'}
                        </button>
                    )}
                </div>
            </div>
        </div>,
        document.body
    );
};

export default ProfileSettingsModal;
