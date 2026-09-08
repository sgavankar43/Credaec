import React, { useCallback, useMemo, useState } from 'react';
import { ToastContext, type Toast, type ToastType } from './ToastContext';

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const [toasts, setToasts] = useState<Toast[]>([]);

    const dismiss = useCallback((id: string) => {
        setToasts(prev => prev.filter(t => t.id !== id));
    }, []);

    const showToast = useCallback((message: string, type: ToastType = 'info') => {
        const id = `${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
        setToasts(prev => [...prev, { id, message, type }]);
        setTimeout(() => dismiss(id), 3000);
    }, [dismiss]);

    const success = useCallback((message: string) => showToast(message, 'success'), [showToast]);
    const error = useCallback((message: string) => showToast(message, 'error'), [showToast]);
    const info = useCallback((message: string) => showToast(message, 'info'), [showToast]);

    const value = useMemo(() => ({
        toasts,
        showToast,
        success,
        error,
        info,
        dismiss
    }), [toasts, showToast, success, error, info, dismiss]);

    return (
        <ToastContext.Provider value={value}>
            {children}
        </ToastContext.Provider>
    );
};
