import React from 'react';
import { Calendar } from 'lucide-react';

interface TimerHeaderProps {
    onOpenManualEntry?: () => void;
}

const TimerHeader: React.FC<TimerHeaderProps> = ({ onOpenManualEntry }) => {
    return (
        <div className="erp-page-header">
            <div>
                <h1 className="erp-page-title">Timer</h1>
                <p className="erp-page-subtitle">Track live work or submit manual entries for admin verification.</p>
            </div>
            <div className="flex items-center gap-2">
                {onOpenManualEntry && (
                    <button
                        type="button"
                        onClick={onOpenManualEntry}
                        className="erp-btn erp-btn-secondary"
                    >
                        <Calendar className="h-4 w-4" />
                        Submit manual entry
                    </button>
                )}
            </div>
        </div>
    );
};

export default TimerHeader;
