import React from 'react';
import { AlertTriangle, X } from 'lucide-react';

interface ConfirmDialogProps {
    isOpen: boolean;
    title: string;
    message: React.ReactNode;
    confirmLabel?: string;
    cancelLabel?: string;
    confirmVariant?: 'danger' | 'primary';
    onConfirm: () => void;
    onCancel: () => void;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
    isOpen,
    title,
    message,
    confirmLabel = 'Confirm',
    cancelLabel = 'Cancel',
    confirmVariant = 'primary',
    onConfirm,
    onCancel
}) => {
    if (!isOpen) return null;

    return (
        <div className="erp-modal-backdrop">
            <div className="erp-panel w-full max-w-md shadow-popover overflow-hidden">
                <div className="flex items-start gap-3.5 p-6">
                    <div className={`mt-0.5 shrink-0 ${confirmVariant === 'danger' ? 'text-error' : 'text-accent'}`}>
                        <AlertTriangle className="h-5 w-5" />
                    </div>
                    <div className="flex-1 min-w-0">
                        <h3 className="text-base font-semibold text-ink">{title}</h3>
                        <p className="mt-1 text-sm text-ink-2">{message}</p>
                    </div>
                    <button
                        type="button"
                        aria-label="Close dialog"
                        onClick={onCancel}
                        className="text-muted-ink hover:text-ink transition-colors"
                    >
                        <X className="h-4 w-4" />
                    </button>
                </div>
                <div className="flex items-center justify-end gap-2.5 px-6 py-3.5 bg-paper-2 border-t border-rule">
                    <button
                        type="button"
                        onClick={onCancel}
                        className="erp-btn erp-btn-secondary"
                    >
                        {cancelLabel}
                    </button>
                    <button
                        type="button"
                        onClick={onConfirm}
                        className={confirmVariant === 'danger' ? 'erp-btn erp-btn-danger' : 'erp-btn erp-btn-primary'}
                    >
                        {confirmLabel}
                    </button>
                </div>
            </div>
        </div>
    );
};
