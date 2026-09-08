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

    const renderToggle = (label: string, description: string, field: keyof ProjectClientConfig) => (
        <div className="flex items-center justify-between py-2 border-b border-slate-50">
            <div>
                <span className="text-sm font-medium text-slate-700">{label}</span>
                <p className="text-xs text-slate-500">{description}</p>
            </div>
            <button
                onClick={() => handleChange(field, !data[field])}
                className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${data[field] ? 'bg-blue-600' : 'bg-slate-200'}`}
            >
                <span className={`inline-block h-4 w-4 transform rounded-full bg-white transition ${data[field] ? 'translate-x-6' : 'translate-x-1'}`} />
            </button>
        </div>
    );

    return (
        <div className="space-y-6">

            {/* Client Settings */}
            <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm">
                <div className="flex items-center space-x-3 mb-4">
                    <div className="p-2 bg-blue-50 text-blue-600 rounded-lg">
                        <Building className="h-5 w-5" />
                    </div>
                    <h3 className="text-lg font-semibold text-slate-900">Client Configuration</h3>
                </div>

                <div className="space-y-4">
                    {renderToggle('Require Client Email & Phone', 'Mandatory fields when creating a new client.', 'requireClientContact')}
                    {renderToggle('Enable Client Categories', 'Group clients by Industry or Type.', 'enableClientCategories')}
                </div>
            </div>

            {/* Project Defaults */}
            <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm">
                <div className="flex items-center space-x-3 mb-4">
                    <div className="p-2 bg-indigo-50 text-indigo-600 rounded-lg">
                        <Briefcase className="h-5 w-5" />
                    </div>
                    <h3 className="text-lg font-semibold text-slate-900">Project Defaults</h3>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div>
                        <label className="block text-sm font-medium text-slate-700 mb-1">Default Project Status</label>
                        <select
                            className="w-full text-sm border-slate-300 rounded-lg focus:ring-blue-500 focus:border-blue-500"
                            value={data.defaultProjectStatus}
                            onChange={(e) => handleChange('defaultProjectStatus', e.target.value as ProjectClientConfig['defaultProjectStatus'])}
                        >
                            <option value="ACTIVE">Active</option>
                            <option value="PLANNING">Planning</option>
                            <option value="ON_HOLD">On Hold</option>
                        </select>
                    </div>

                    <div>
                        <label className="block text-sm font-medium text-slate-700 mb-1">Budget Type Default</label>
                        <select
                            className="w-full text-sm border-slate-300 rounded-lg focus:ring-blue-500 focus:border-blue-500"
                            value={data.defaultBudgetType}
                            onChange={(e) => handleChange('defaultBudgetType', e.target.value as ProjectClientConfig['defaultBudgetType'])}
                        >
                            <option value="HOURS">Total Project Hours</option>
                            <option value="FEES">Total Project Fees</option>
                            <option value="NONE">No Budget</option>
                        </select>
                    </div>

                    <div className="col-span-2">
                        <h4 className="text-sm font-medium text-slate-900 mb-3">Assignment Rules</h4>
                        <div className="space-y-3">
                            <div className="flex items-center">
                                <input
                                    type="checkbox"
                                    checked={data.allowMultiProjectAssignment}
                                    onChange={(e) => handleChange('allowMultiProjectAssignment', e.target.checked)}
                                    className="h-4 w-4 text-blue-600 rounded border-slate-300"
                                />
                                <span className="ml-2 text-sm text-slate-600">Allow employees to be assigned to multiple projects</span>
                            </div>
                            <div className="flex items-center">
                                <input
                                    type="checkbox"
                                    checked={data.requireProjectManager}
                                    onChange={(e) => handleChange('requireProjectManager', e.target.checked)}
                                    className="h-4 w-4 text-blue-600 rounded border-slate-300"
                                />
                                <span className="ml-2 text-sm text-slate-600">Require Project Manager for every project</span>
                            </div>
                        </div>
                    </div>
                </div>
            </div>

        </div>
    );
};

export default ProjectClientSettings;
