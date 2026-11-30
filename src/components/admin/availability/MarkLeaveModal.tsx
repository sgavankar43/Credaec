import React, { useState, useEffect } from 'react';
import { X } from 'lucide-react';
import type { AvailabilityEvent } from '../../../types/schema';
import { apiClient } from '../../../services/apiClient';
import type { User } from '../../../types/schema';

interface MarkLeaveModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSave: (data: Omit<AvailabilityEvent, 'id' | 'createdAt'>) => void;
    initialEvent?: AvailabilityEvent | null;
}

const MarkLeaveModal: React.FC<MarkLeaveModalProps> = ({ isOpen, onClose, onSave, initialEvent }) => {
    const [employeeId, setEmployeeId] = useState(initialEvent?.resourceId || '');
    const [startDate, setStartDate] = useState(initialEvent?.startDate || '');
    const [endDate, setEndDate] = useState(initialEvent?.endDate || '');
    const [type, setType] = useState<AvailabilityEvent['subType']>(initialEvent?.subType || 'OTHER');
    const [notes, setNotes] = useState(initialEvent?.notes || '');

    const [employees, setEmployees] = useState<User[]>([]);

    useEffect(() => {
        apiClient.get<User[]>('/users').then(users => {
            setEmployees(users.filter(u => u.status === 'ACTIVE'));
        }).catch(() => {});
    }, []);

    const selectedEmployee = employees.find(e => e.id === employeeId);

    if (!isOpen) return null;

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (!selectedEmployee) return;
        onSave({
            title: selectedEmployee.name,
            resourceId: selectedEmployee.id,
            startDate,
            endDate: endDate || startDate,
            type: 'LEAVE',
            subType: type,
            notes
        });
        onClose();
    };

    const handleClose = () => {
        setEmployeeId('');
        setStartDate('');
        setEndDate('');
        setType('OTHER');
        setNotes('');
        onClose();
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm">
            <div className="bg-white rounded-xl shadow-xl w-full max-w-md overflow-hidden animate-in fade-in zoom-in duration-200">
                <div className="flex justify-between items-center p-4 border-b border-slate-100 bg-slate-50/50">
                    <h3 className="font-semibold text-slate-900">{initialEvent ? 'Edit Employee Leave' : 'Mark Employee Leave'}</h3>
                    <button onClick={handleClose} className="p-1 hover:bg-slate-200/50 rounded-lg transition-colors">
                        <X className="h-5 w-5 text-slate-500" />
                    </button>
                </div>

                <form onSubmit={handleSubmit} className="p-4 space-y-4">
                    <div>
                        <label className="block text-sm font-medium text-slate-700 mb-1">Employee <span className="text-rose-500">*</span></label>
                        <select
                            required
                            className="w-full text-sm border-slate-300 rounded-lg focus:ring-blue-500 focus:border-blue-500"
                            value={employeeId}
                            onChange={(e) => setEmployeeId(e.target.value)}
                        >
                            <option value="" disabled>Select an employee...</option>
                            {employees.map(emp => (
                                <option key={emp.id} value={emp.id}>
                                    {emp.name} — {emp.designation}
                                </option>
                            ))}
                        </select>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                        <div>
                            <label className="block text-sm font-medium text-slate-700 mb-1">From Date <span className="text-rose-500">*</span></label>
                            <input
                                type="date"
                                required
                                className="w-full text-sm border-slate-300 rounded-lg focus:ring-blue-500 focus:border-blue-500"
                                value={startDate}
                                onChange={(e) => setStartDate(e.target.value)}
                            />
                        </div>
                        <div>
                            <label className="block text-sm font-medium text-slate-700 mb-1">To Date</label>
                            <input
                                type="date"
                                min={startDate || undefined}
                                className="w-full text-sm border-slate-300 rounded-lg focus:ring-blue-500 focus:border-blue-500"
                                value={endDate}
                                onChange={(e) => setEndDate(e.target.value)}
                            />
                        </div>
                    </div>

                    <div>
                        <label className="block text-sm font-medium text-slate-700 mb-1">Leave Type</label>
                        <select
                            className="w-full text-sm border-slate-300 rounded-lg focus:ring-blue-500 focus:border-blue-500"
                            value={type}
                            onChange={(e) => setType(e.target.value as AvailabilityEvent['subType'])}
                        >
                            <option value="SICK">Sick Leave</option>
                            <option value="CASUAL">Casual Leave</option>
                            <option value="WFH">Work From Home</option>
                            <option value="OTHER">Other</option>
                        </select>
                    </div>

                    <div>
                        <label className="block text-sm font-medium text-slate-700 mb-1">Notes</label>
                        <textarea
                            className="w-full text-sm border-slate-300 rounded-lg focus:ring-blue-500 focus:border-blue-500 h-20 resize-none"
                            placeholder="Reason for leave..."
                            value={notes}
                            onChange={(e) => setNotes(e.target.value)}
                        />
                    </div>

                    <div className="flex justify-end space-x-3 pt-2">
                        <button
                            type="button"
                            onClick={handleClose}
                            className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            className="px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800"
                        >
                            {initialEvent ? 'Update Leave' : 'Save Leave'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
};

export default MarkLeaveModal;
