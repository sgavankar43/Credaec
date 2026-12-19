import React from 'react';
import { Briefcase, Building } from 'lucide-react';
import type { ProjectClientConfig } from '../../../services/settingsService';

interface ProjectClientSettingsProps {
    data: ProjectClientConfig;
    onChange: (data: Partial<ProjectClientConfig>) => void;
}

const ProjectClientSettings: React.FC<ProjectClientSettingsProps> = ({ data, onChange }) => {
    const handleChange = <K extends keyof ProjectClientConfig>(field: K, value: ProjectClientConfig[K]) => {
        onChange({ [field]: value });
    };

    return (
        <div className="space-y-6">
            <div className="erp-panel p-6 space-y-5">
                <div className="flex items-center gap-3 pb-3 border-b border-rule">
                    <div className="p-2 bg-accent-soft text-accent rounded-input">
                        <Building className="h-4 w-4" />
                    </div>
                    <div>
                        <h3 className="text-base font-semibold text-ink">Client Setup Rules</h3>
                        <p className="text-xs text-muted-ink">Defaults applied when creating new client organizations.</p>
                    </div>
                </div>

                <label className="flex items-center justify-between gap-4 cursor-pointer">
                    <div>
                        <span className="text-sm font-medium text-ink">Require Client Email &amp; Phone</span>
                        <p className="text-xs text-muted-ink">Prompt for primary contact details on new client onboarding.</p>
                    </div>
                    <input
                        type="checkbox"
                        checked={data.requireClientContact}
                        onChange={e => handleChange('requireClientContact', e.target.checked)}
                        className="h-4 w-4 accent-accent"
                    />
                </label>
            </div>

            <div className="erp-panel p-6 space-y-5">
                <div className="flex items-center gap-3 pb-3 border-b border-rule">
                    <div className="p-2 bg-accent-soft text-accent rounded-input">
                        <Briefcase className="h-4 w-4" />
                    </div>
                    <div>
                        <h3 className="text-base font-semibold text-ink">Project Defaults</h3>
                        <p className="text-xs text-muted-ink">Initial lifecycle status for newly configured projects.</p>
                    </div>
                </div>

                <div className="max-w-xs">
                    <label htmlFor="pcs-status" className="block text-sm font-medium text-ink-2 mb-1.5">
                        Default Project Status
                    </label>
                    <select
                        id="pcs-status"
                        className="erp-select w-full"
                        value={data.defaultProjectStatus}
                        onChange={e =>
                            handleChange('defaultProjectStatus', e.target.value as ProjectClientConfig['defaultProjectStatus'])
                        }
                    >
                        <option value="ACTIVE">ACTIVE</option>
                        <option value="PLANNING">PLANNING</option>
                        <option value="ON_HOLD">ON_HOLD</option>
                    </select>
                </div>
            </div>
        </div>
    );
};

export default ProjectClientSettings;
