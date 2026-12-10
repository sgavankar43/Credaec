import React from 'react';
import { Bell, Briefcase, Building2, Database, Shield } from 'lucide-react';
import { cn } from '../../../lib/utils';

export type SettingsSection = 'COMPANY' | 'PROJECTS' | 'NOTIFICATIONS' | 'SECURITY' | 'DATA';

interface SettingsSidebarProps {
    activeSection: SettingsSection;
    onSelectSection: (section: SettingsSection) => void;
}

const SettingsSidebar: React.FC<SettingsSidebarProps> = ({ activeSection, onSelectSection }) => {
    const menuItems: { id: SettingsSection; label: string; icon: React.ElementType }[] = [
        { id: 'COMPANY', label: 'Company Setup', icon: Building2 },
        { id: 'PROJECTS', label: 'Projects & Clients', icon: Briefcase },
        { id: 'NOTIFICATIONS', label: 'Notifications', icon: Bell },
        { id: 'SECURITY', label: 'Security & Access', icon: Shield },
        { id: 'DATA', label: 'Data & Audit Logs', icon: Database },
    ];

    return (
        <div className="w-64 flex-shrink-0 bg-paper border border-rule rounded-card overflow-hidden h-fit">
            <div className="p-4 bg-paper-2 border-b border-rule">
                <h3 className="font-semibold text-ink-2">Settings Menu</h3>
            </div>
            <nav className="p-2 space-y-1">
                {menuItems.map(item => (
                    <button
                        key={item.id}
                        type="button"
                        onClick={() => onSelectSection(item.id)}
                        className={cn(
                            'w-full flex items-center px-3 py-2.5 text-sm font-medium rounded-lg transition-colors',
                            activeSection === item.id
                                ? 'bg-accent-soft text-accent'
                                : 'text-ink-2 hover:bg-paper-2 hover:text-ink',
                        )}
                    >
                        <item.icon
                            className={cn('h-4 w-4 mr-3', activeSection === item.id ? 'text-accent' : 'text-muted-ink')}
                        />
                        {item.label}
                    </button>
                ))}
            </nav>
        </div>
    );
};

export default SettingsSidebar;
