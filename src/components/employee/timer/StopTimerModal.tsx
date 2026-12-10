import React from 'react';
import { AlertCircle, X } from 'lucide-react';

interface StopTimerModalProps {
    isOpen: boolean;
    onClose: () => void;
    onConfirm: () => void;
}

const StopTimerModal: React.FC<StopTimerModalProps> = ({ isOpen, onClose, onConfirm }) => {
    if (!isOpen) return null;

    return (
        <div className="erp-modal-backdrop">
            <div className="erp-panel shadow-popover max-w-md w-full p-6 relative">
                <button
                    onClick={onClose}
                    className="absolute top-4 right-4 text-muted-ink hover:text-ink-2 transition-colors"
                >
                    <X className="h-5 w-5" />
                </button>

                <div className="flex items-start space-x-4">
                    <div className="h-10 w-10 rounded-full bg-error-soft flex items-center justify-center flex-shrink-0">
                        <AlertCircle className="h-5 w-5 text-error" />
                    </div>
                    <div>
                        <h3 className="text-lg font-bold text-ink">Stop Timer & Save Entry?</h3>
                        <p className="text-sm text-muted-ink mt-1 leading-relaxed">
                            This will stop the current timer and save your work log.
                        </p>
                    </div>
                </div>

                <div className="mt-6 flex items-center justify-end space-x-3">
                    <button
                        onClick={onClose}
                        className="px-4 py-2 bg-paper border border-rule rounded-lg text-sm font-medium text-ink-2 hover:bg-paper-2 transition-colors"
                    >
                        Cancel
                    </button>
                    <button
                        onClick={onConfirm}
                        className="px-4 py-2 bg-error text-white rounded-lg text-sm font-medium hover:bg-error  shadow-red-200 transition-colors"
                    >
                        Stop & Save
                    </button>
                </div>
            </div>
        </div>
    );
};

export default StopTimerModal;
