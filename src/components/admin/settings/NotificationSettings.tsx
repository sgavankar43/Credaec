import React from 'react';
import { Bell, Mail } from 'lucide-react';
import type { AppSettings } from '../../../services/settingsService';

interface NotificationSettingsProps {
    data: AppSettings['notifications'];
    onChange: (data: Partial<AppSettings['notifications']>) => void;
}

const NotificationSettings: React.FC<NotificationSettingsProps> = ({ data, onChange }) => {
    const handleChange = (field: keyof AppSettings['notifications'], value: boolean) => {
        onChange({ [field]: value });
    };

    return (
        <div className="erp-panel p-6 space-y-5">
            <h3 className="text-base font-semibold text-ink pb-3 border-b border-rule">Assignment Notifications</h3>

            <div className="space-y-4">
                <label className="flex items-center justify-between gap-4 py-2 border-b border-rule cursor-pointer">
                    <div className="flex items-center gap-3">
                        <div className="p-2 bg-accent-soft text-accent rounded-input">
                            <Mail className="h-4 w-4" />
                        </div>
                        <div>
                            <span className="text-sm font-medium text-ink">Email Assignment Alerts</span>
                            <p className="text-xs text-muted-ink">
                                Send onboarding and project / change-request assignment emails via SMTP.
                            </p>
                        </div>
                    </div>
                    <input
                        type="checkbox"
                        checked={data.emailAlerts}
                        onChange={e => handleChange('emailAlerts', e.target.checked)}
                        className="h-4 w-4 accent-accent"
                    />
                </label>

                <label className="flex items-center justify-between gap-4 py-2 cursor-pointer">
                    <div className="flex items-center gap-3">
                        <div className="p-2 bg-warning-soft text-warning rounded-input">
                            <Bell className="h-4 w-4" />
                        </div>
                        <div>
                            <span className="text-sm font-medium text-ink">In-App Dashboard Notifications</span>
                            <p className="text-xs text-muted-ink">
                                Deliver project and change-request assignment alerts in the employee header and dashboard.
                            </p>
                        </div>
                    </div>
                    <input
                        type="checkbox"
                        checked={data.inAppAlerts}
                        onChange={e => handleChange('inAppAlerts', e.target.checked)}
                        className="h-4 w-4 accent-accent"
                    />
                </label>
            </div>
        </div>
    );
};

export default NotificationSettings;
