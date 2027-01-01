import React from 'react';
import { ClipboardEdit, Play } from 'lucide-react';

interface TimerHeaderProps {
    activeMode: 'LIVE' | 'MANUAL';
    onModeChange: (mode: 'LIVE' | 'MANUAL') => void;
}

const TimerHeader: React.FC<TimerHeaderProps> = ({ activeMode, onModeChange }) => {
    return (
        <div className="erp-page-header">
            <div>
                <h1 className="erp-page-title">Timer &amp; Time Entry</h1>
                <p className="erp-page-subtitle">
                    Use Live Timer (auto-approved &amp; open for review) or submit a Manual Entry for admin approval.
                </p>
            </div>
            <div className="inline-flex items-center border border-rule rounded-input overflow-hidden bg-paper shrink-0" role="tablist" aria-label="Time entry mode">
                <button
                    type="button"
                    role="tab"
                    aria-selected={activeMode === 'LIVE'}
                    onClick={() => onModeChange('LIVE')}
                    className={`px-3.5 py-2 text-sm font-medium inline-flex items-center gap-1.5 transition-colors active:opacity-90 ${
                        activeMode === 'LIVE'
                            ? 'bg-accent text-accent-foreground'
                            : 'text-ink-2 hover:bg-paper-2'
                    }`}
                >
                    <Play className="h-3.5 w-3.5" />
                    Live Timer
                </button>
                <button
                    type="button"
                    role="tab"
                    aria-selected={activeMode === 'MANUAL'}
                    onClick={() => onModeChange('MANUAL')}
                    className={`px-3.5 py-2 text-sm font-medium inline-flex items-center gap-1.5 border-l border-rule transition-colors active:opacity-90 ${
                        activeMode === 'MANUAL'
                            ? 'bg-accent text-accent-foreground'
                            : 'text-ink-2 hover:bg-paper-2'
                    }`}
                >
                    <ClipboardEdit className="h-3.5 w-3.5" />
                    Manual Entry
                </button>
            </div>
        </div>
    );
};

export default TimerHeader;
