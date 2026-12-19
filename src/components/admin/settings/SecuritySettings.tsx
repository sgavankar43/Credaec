import React from 'react';
import { Lock, LogOut } from 'lucide-react';
import type { SecurityConfig } from '../../../services/settingsService';

interface SecuritySettingsProps {
    data: SecurityConfig;
    onChange: (data: Partial<SecurityConfig>) => void;
}

const SecuritySettings: React.FC<SecuritySettingsProps> = ({ data, onChange }) => {
    const handleChange = <K extends keyof SecurityConfig>(field: K, value: SecurityConfig[K]) => {
        onChange({ [field]: value });
    };

    return (
        <div className="erp-panel p-6 space-y-5">
            <h3 className="text-base font-semibold text-ink pb-3 border-b border-rule">Authentication Policy</h3>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5 max-w-2xl">
                <div>
                    <label htmlFor="sec-min-pw" className="flex items-center gap-2 text-sm font-medium text-ink-2 mb-1.5">
                        <Lock className="h-4 w-4 text-muted-ink" />
                        Minimum Password Length
                    </label>
                    <input
                        id="sec-min-pw"
                        type="number"
                        min={8}
                        max={64}
                        className="erp-input w-full font-mono"
                        value={data.minPasswordLength}
                        onChange={e => handleChange('minPasswordLength', Math.max(8, parseInt(e.target.value, 10) || 8))}
                    />
                </div>

                <div>
                    <label htmlFor="sec-timeout" className="flex items-center gap-2 text-sm font-medium text-ink-2 mb-1.5">
                        <LogOut className="h-4 w-4 text-muted-ink" />
                        Idle Session Timeout (Minutes)
                    </label>
                    <input
                        id="sec-timeout"
                        type="number"
                        min={5}
                        max={1440}
                        className="erp-input w-full font-mono"
                        value={data.sessionTimeoutMinutes}
                        onChange={e => handleChange('sessionTimeoutMinutes', Math.max(5, parseInt(e.target.value, 10) || 30))}
                    />
                </div>
            </div>
        </div>
    );
};

export default SecuritySettings;
