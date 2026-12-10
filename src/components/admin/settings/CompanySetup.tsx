import React from 'react';
import type { CompanyConfig } from '../../../services/settingsService';

interface CompanySetupProps {
    data: CompanyConfig;
    onChange: (data: Partial<CompanyConfig>) => void;
}

const CompanySetup: React.FC<CompanySetupProps> = ({ data, onChange }) => {
    const handleChange = <K extends keyof CompanyConfig>(field: K, value: CompanyConfig[K]) => {
        onChange({ [field]: value });
    };

    const toggleWorkingDay = (day: string) => {
        const currentDays = data.workingDays || [];
        const newDays = currentDays.includes(day)
            ? currentDays.filter(d => d !== day)
            : [...currentDays, day];
        handleChange('workingDays', newDays);
    };

    const days = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'];

    return (
        <div className="space-y-6">
            <div className="erp-panel p-6">
                <h3 className="text-base font-semibold text-ink pb-3 mb-5 border-b border-rule">Company Profile</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                    <div className="md:col-span-2">
                        <label htmlFor="cs-name" className="block text-sm font-medium text-ink-2 mb-1">Company name</label>
                        <input
                            id="cs-name"
                            type="text"
                            className="erp-input w-full"
                            value={data.name}
                            onChange={(e) => handleChange('name', e.target.value)}
                        />
                    </div>

                    <div className="md:col-span-2">
                        <label htmlFor="cs-addr" className="block text-sm font-medium text-ink-2 mb-1">Address</label>
                        <input
                            id="cs-addr"
                            type="text"
                            className="erp-input w-full"
                            value={data.address}
                            onChange={(e) => handleChange('address', e.target.value)}
                        />
                    </div>

                    <div>
                        <label htmlFor="cs-city" className="block text-sm font-medium text-ink-2 mb-1">City</label>
                        <input
                            id="cs-city"
                            type="text"
                            className="erp-input w-full"
                            value={data.city}
                            onChange={(e) => handleChange('city', e.target.value)}
                        />
                    </div>

                    <div>
                        <label htmlFor="cs-state" className="block text-sm font-medium text-ink-2 mb-1">State or region</label>
                        <input
                            id="cs-state"
                            type="text"
                            className="erp-input w-full"
                            value={data.state}
                            onChange={(e) => handleChange('state', e.target.value)}
                        />
                    </div>

                    <div>
                        <label htmlFor="cs-country" className="block text-sm font-medium text-ink-2 mb-1">Country</label>
                        <input
                            id="cs-country"
                            type="text"
                            className="erp-input w-full"
                            value={data.country}
                            onChange={(e) => handleChange('country', e.target.value)}
                        />
                    </div>

                    <div>
                        <label htmlFor="cs-tz" className="block text-sm font-medium text-ink-2 mb-1">Timezone</label>
                        <select
                            id="cs-tz"
                            className="erp-select w-full"
                            value={data.timezone}
                            onChange={(e) => handleChange('timezone', e.target.value)}
                        >
                            <option value="UTC-8">Pacific Time (UTC-8)</option>
                            <option value="UTC-5">Eastern Time (UTC-5)</option>
                            <option value="UTC+0">UTC</option>
                            <option value="UTC+5:30">India Standard Time (IST)</option>
                        </select>
                    </div>
                </div>
            </div>

            <div className="erp-panel p-6">
                <h3 className="text-base font-semibold text-ink pb-3 mb-5 border-b border-rule">Business Rules</h3>
                <div className="space-y-6">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                        <div>
                            <label htmlFor="cs-curr" className="block text-sm font-medium text-ink-2 mb-1">Default currency</label>
                            <select
                                id="cs-curr"
                                className="erp-select w-full"
                                value={data.currency}
                                onChange={(e) => handleChange('currency', e.target.value as CompanyConfig['currency'])}
                            >
                                <option value="USD">USD ($)</option>
                                <option value="INR">INR (₹)</option>
                                <option value="EUR">EUR (€)</option>
                            </select>
                        </div>

                        <div>
                            <label htmlFor="cs-start" className="block text-sm font-medium text-ink-2 mb-1">Week start day</label>
                            <select
                                id="cs-start"
                                className="erp-select w-full"
                                value={data.weekStartDay}
                                onChange={(e) => handleChange('weekStartDay', e.target.value as CompanyConfig['weekStartDay'])}
                            >
                                <option value="MONDAY">Monday</option>
                                <option value="SUNDAY">Sunday</option>
                            </select>
                        </div>
                    </div>

                    <div>
                        <span className="block text-sm font-medium text-ink-2 mb-2.5">Working days</span>
                        <div className="flex flex-wrap gap-2">
                            {days.map(day => (
                                <button
                                    key={day}
                                    type="button"
                                    onClick={() => toggleWorkingDay(day)}
                                    className={`px-3.5 py-2 text-xs font-medium rounded-input border transition-colors ${
                                        data.workingDays.includes(day)
                                            ? 'bg-accent text-accent-foreground border-accent'
                                            : 'bg-paper text-ink-2 border-rule hover:border-rule-2'
                                    }`}
                                >
                                    {day.charAt(0) + day.slice(1).toLowerCase()}
                                </button>
                            ))}
                        </div>
                        <p className="text-xs text-muted-ink mt-2">Select the typical working days for your organization.</p>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default CompanySetup;
