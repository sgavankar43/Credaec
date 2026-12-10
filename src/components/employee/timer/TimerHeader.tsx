import React from 'react';
import { Calendar, HelpCircle, FileText } from 'lucide-react';

import { useNavigate } from 'react-router-dom';

const TimerHeader: React.FC = () => {
    const navigate = useNavigate();

    return (
        <div className="flex items-center justify-between mb-8">
            <div>
                <h1 className="text-2xl font-bold text-ink">Timer</h1>
                <p className="text-muted-ink text-sm mt-1">Track your working time live</p>
            </div>
            <div className="flex items-center space-x-3">
                <button
                    onClick={() => navigate('/employee/timesheet', { state: { openAddEntry: true } })}
                    className="flex items-center px-4 py-2 bg-paper border border-rule rounded-lg text-sm font-medium text-ink-2 hover:bg-paper-2 transition-colors "
                >
                    <Calendar className="h-4 w-4 mr-2 text-muted-ink" />
                    Manual Entry
                </button>
                <button
                    onClick={() => navigate('/employee/timesheet')}
                    className="flex items-center px-4 py-2 bg-paper border border-rule rounded-lg text-sm font-medium text-ink-2 hover:bg-paper-2 transition-colors "
                >
                    <FileText className="h-4 w-4 mr-2 text-muted-ink" />
                    View Timesheet
                </button>
                <button className="p-2 text-muted-ink hover:text-ink-2 transition-colors">
                    <HelpCircle className="h-5 w-5" />
                </button>
            </div>
        </div>
    );
};

export default TimerHeader;
