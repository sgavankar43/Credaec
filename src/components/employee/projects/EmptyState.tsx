import React from 'react';
import { FolderOpen, RefreshCcw } from 'lucide-react';

interface EmptyStateProps {
    onRefresh: () => void;
}

const EmptyState: React.FC<EmptyStateProps> = ({ onRefresh }) => {
    return (
        <div className="flex flex-col items-center justify-center py-20 bg-paper rounded-card border border-dashed border-rule-2">
            <div className="h-16 w-16 bg-paper-2 rounded-full flex items-center justify-center mb-4">
                <FolderOpen className="h-8 w-8 text-muted-ink" />
            </div>
            <h3 className="text-lg font-bold text-ink mb-1">No projects assigned yet</h3>
            <p className="text-muted-ink mb-6 max-w-sm text-center">
                Contact your Project Manager or Admin to get assigned to a project correctly.
            </p>
            <button
                onClick={onRefresh}
                className="flex items-center px-4 py-2 bg-paper border border-rule rounded-lg text-sm font-medium text-ink-2 hover:bg-paper-2 transition-colors"
            >
                <RefreshCcw className="h-4 w-4 mr-2 text-muted-ink" />
                Refresh list
            </button>
        </div>
    );
};

export default EmptyState;
