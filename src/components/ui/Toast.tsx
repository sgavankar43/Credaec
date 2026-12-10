import React from 'react';
import { CheckCircle, AlertCircle, Info, X } from 'lucide-react';
import { useToast } from '../../hooks/useToast';
import { cn } from '../../lib/utils';

const icons = {
    success: CheckCircle,
    error: AlertCircle,
    info: Info
};

const styles = {
    success: 'bg-success-soft text-success border-success/30',
    error: 'bg-error-soft text-error border-error/30',
    info: 'bg-accent-soft text-accent border-accent/30'
};

export const ToastContainer: React.FC = () => {
    const { toasts, dismiss } = useToast();

    if (toasts.length === 0) return null;

    return (
        <div className="fixed top-4 right-4 z-[500] flex flex-col gap-2 w-full max-w-sm pointer-events-none">
            {toasts.map(toast => {
                const Icon = icons[toast.type];
                return (
                    <div
                        key={toast.id}
                        className={cn(
                            'pointer-events-auto flex items-start gap-3 rounded-card border p-3.5 shadow-popover',
                            styles[toast.type]
                        )}
                    >
                        <Icon className="h-4 w-4 shrink-0 mt-0.5" />
                        <p className="flex-1 text-sm font-medium">{toast.message}</p>
                        <button
                            type="button"
                            aria-label="Dismiss notification"
                            onClick={() => dismiss(toast.id)}
                            className="shrink-0 text-current opacity-70 hover:opacity-100 transition-opacity"
                        >
                            <X className="h-4 w-4" />
                        </button>
                    </div>
                );
            })}
        </div>
    );
};
