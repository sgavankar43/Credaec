import React, { useEffect, useState } from 'react';
import { History, RotateCcw, Save } from 'lucide-react';
import SettingsSidebar, { type SettingsSection } from '../../../components/admin/settings/SettingsSidebar';
import { settingsService, type AppSettings } from '../../../services/settingsService';
import { useToast } from '../../../hooks/useToast';
import CompanySetup from '../../../components/admin/settings/CompanySetup';
import ProjectClientSettings from '../../../components/admin/settings/ProjectClientSettings';
import NotificationSettings from '../../../components/admin/settings/NotificationSettings';
import SecuritySettings from '../../../components/admin/settings/SecuritySettings';
import AuditLogsSettings from '../../../components/admin/settings/AuditLogsSettings';

const SettingsPage: React.FC = () => {
    const { success, error } = useToast();
    const [activeSection, setActiveSection] = useState<SettingsSection>('COMPANY');
    const [settings, setSettings] = useState<AppSettings | null>(null);
    const [hasChanges, setHasChanges] = useState(false);

    useEffect(() => {
        settingsService
            .getSettings()
            .then(setSettings)
            .catch(() => setSettings(null));
    }, []);

    const handleSave = async () => {
        if (!settings) return;
        try {
            await settingsService.updateSettings(settings);
            success('Settings saved successfully!');
            setHasChanges(false);
        } catch {
            error('Could not save settings. Please try again.');
        }
    };

    const handleReset = () => {
        settingsService
            .getSettings()
            .then(setSettings)
            .catch(() => {});
        setHasChanges(false);
    };

    const handleUpdateSection = <K extends keyof AppSettings>(section: K, data: Partial<AppSettings[K]>) => {
        if (!settings) return;
        setSettings(prev =>
            prev
                ? {
                      ...prev,
                      [section]: { ...prev[section], ...data },
                  }
                : null,
        );
        setHasChanges(true);
    };

    const renderContent = () => {
        if (!settings) return <div className="text-sm text-muted-ink">Loading…</div>;

        switch (activeSection) {
            case 'COMPANY':
                return <CompanySetup data={settings.company} onChange={d => handleUpdateSection('company', d)} />;
            case 'PROJECTS':
                return (
                    <ProjectClientSettings
                        data={settings.projects}
                        onChange={d => handleUpdateSection('projects', d)}
                    />
                );
            case 'NOTIFICATIONS':
                return (
                    <NotificationSettings
                        data={settings.notifications}
                        onChange={d => handleUpdateSection('notifications', d)}
                    />
                );
            case 'SECURITY':
                return <SecuritySettings data={settings.security} onChange={d => handleUpdateSection('security', d)} />;
            case 'DATA':
                return <AuditLogsSettings />;
            default:
                return null;
        }
    };

    return (
        <div className="erp-page">
            <div className="erp-page-header">
                <div>
                    <h1 className="erp-page-title">Settings</h1>
                    <p className="erp-page-subtitle">Organization setup, notification defaults, security, and audit log</p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    <button
                        type="button"
                        onClick={() => setActiveSection('DATA')}
                        className="erp-btn erp-btn-secondary"
                    >
                        <History className="h-4 w-4" />
                        Audit History
                    </button>
                    <button type="button" onClick={handleReset} className="erp-btn erp-btn-secondary">
                        <RotateCcw className="h-4 w-4" />
                        Reset
                    </button>
                    <button
                        type="button"
                        onClick={handleSave}
                        disabled={!hasChanges}
                        className="erp-btn erp-btn-primary"
                    >
                        <Save className="h-4 w-4" />
                        Save Changes
                    </button>
                </div>
            </div>

            <div className="flex flex-col md:flex-row gap-6">
                <SettingsSidebar activeSection={activeSection} onSelectSection={setActiveSection} />
                <div className="flex-1 min-w-0">{renderContent()}</div>
            </div>
        </div>
    );
};

export default SettingsPage;
