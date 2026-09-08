import React, { useState, useEffect } from 'react';
import { X, Save, Calendar, Upload } from 'lucide-react';
import { mockBackend } from '../../../services/mockBackend';
import { useAuth } from '../../../hooks/useAuth';
import { useToast } from '../../../hooks/useToast';
import type { Project, TimeEntry, TaskCategory } from '../../../types/schema';

interface AddEntryModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSave: () => void;
    selectedDate?: string;
}

const pad = (n: number) => n.toString().padStart(2, '0');

const AddEntryModal: React.FC<AddEntryModalProps> = ({ isOpen, onClose, onSave, selectedDate }) => {
    const { user } = useAuth();
    const { error } = useToast();
    const [projects, setProjects] = useState<Project[]>([]);
    const [categories, setCategories] = useState<TaskCategory[]>([]);
    const [proofFile, setProofFile] = useState<File | null>(null);
    const [formData, setFormData] = useState({
        projectId: '',
        categoryId: '',
        description: '',
        hours: 0,
        minutes: 0,
        isBillable: true,
        date: selectedDate || new Date().toISOString().split('T')[0]
    });

    useEffect(() => {
        if (isOpen) {
            setProjects(mockBackend.getProjects());
            setCategories(mockBackend.getTaskCategories());
            setProofFile(null);
            setFormData(prev => ({
                ...prev,
                date: selectedDate || new Date().toISOString().split('T')[0]
            }));
        }
    }, [isOpen, selectedDate]);

    const handleCategoryChange = (categoryId: string) => {
        const category = categories.find(c => c.id === categoryId);
        setFormData(prev => ({
            ...prev,
            categoryId,
            isBillable: category ? category.isBillable : prev.isBillable
        }));
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!user) return;

        const totalMinutes = (Number(formData.hours) * 60) + Number(formData.minutes);

        if (totalMinutes === 0) {
            error('Please enter duration (hours or minutes)');
            return;
        }

        if (!formData.categoryId) {
            error('Please select a category');
            return;
        }

        try {
            const startHour = 9;
            const endHour = startHour + Math.floor(totalMinutes / 60);
            const endMinutes = totalMinutes % 60;
            const startTime = new Date(`${formData.date}T${pad(startHour)}:00:00`).toISOString();
            const endTime = new Date(`${formData.date}T${pad(endHour)}:${pad(endMinutes)}:00`).toISOString();

            const newEntry: Omit<TimeEntry, 'id' | 'status'> & { status: TimeEntry['status'] } = {
                userId: user.id,
                projectId: formData.projectId,
                categoryId: formData.categoryId,
                description: formData.description,
                startTime,
                endTime,
                durationMinutes: totalMinutes,
                status: 'DRAFT',
                isBillable: formData.isBillable,
                date: formData.date,
                proofUrl: proofFile ? proofFile.name : undefined
            };
            mockBackend.addEntry(newEntry);
            onSave();
            onClose();
        } catch (err) {
            console.error(err);
            error('Failed to save entry');
        }
    };

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="bg-white rounded-xl shadow-xl w-full max-w-lg overflow-hidden animate-in fade-in zoom-in-95 duration-200">
                <div className="flex items-center justify-between p-6 border-b border-slate-100">
                    <h2 className="text-xl font-bold text-slate-900">Add Time Entry</h2>
                    <button onClick={onClose} className="text-slate-400 hover:text-slate-600 transition-colors">
                        <X className="h-5 w-5" />
                    </button>
                </div>

                <form onSubmit={handleSubmit} className="p-6 space-y-4">
                    <div>
                        <label className="block text-sm font-medium text-slate-700 mb-1">Date</label>
                        <div className="relative">
                            <input
                                type="date"
                                required
                                value={formData.date}
                                onChange={(e) => setFormData({ ...formData, date: e.target.value })}
                                className="w-full pl-10 pr-3 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                            />
                            <Calendar className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                        </div>
                    </div>

                    <div>
                        <label className="block text-sm font-medium text-slate-700 mb-1">Project</label>
                        <select
                            required
                            value={formData.projectId}
                            onChange={(e) => setFormData({ ...formData, projectId: e.target.value })}
                            className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                        >
                            <option value="">Select Project</option>
                            {projects.map(p => (
                                <option key={p.id} value={p.id}>{p.name}</option>
                            ))}
                        </select>
                    </div>

                    <div>
                        <label className="block text-sm font-medium text-slate-700 mb-1">
                            Category <span className="text-red-500">*</span>
                        </label>
                        <select
                            required
                            value={formData.categoryId}
                            onChange={(e) => handleCategoryChange(e.target.value)}
                            className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                        >
                            <option value="">Select Category</option>
                            {categories.map(c => (
                                <option key={c.id} value={c.id}>{c.name}</option>
                            ))}
                        </select>
                    </div>

                    <div>
                        <label className="block text-sm font-medium text-slate-700 mb-1">Description</label>
                        <textarea
                            required
                            value={formData.description}
                            onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                            className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                            rows={3}
                            placeholder="What did you work on?"
                        />
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                        <div>
                            <label className="block text-sm font-medium text-slate-700 mb-1">Hours</label>
                            <input
                                type="number"
                                min="0"
                                max="24"
                                value={formData.hours}
                                onChange={(e) => setFormData({ ...formData, hours: Number(e.target.value) })}
                                className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                            />
                        </div>
                        <div>
                            <label className="block text-sm font-medium text-slate-700 mb-1">Minutes</label>
                            <input
                                type="number"
                                min="0"
                                max="59"
                                step="5"
                                value={formData.minutes}
                                onChange={(e) => setFormData({ ...formData, minutes: Number(e.target.value) })}
                                className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                            />
                        </div>
                    </div>

                    <div className="flex items-center justify-between pt-2">
                        <label className="flex items-center space-x-2 cursor-pointer">
                            <input
                                type="checkbox"
                                checked={formData.isBillable}
                                onChange={(e) => setFormData({ ...formData, isBillable: e.target.checked })}
                                className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                            />
                            <span className="text-sm text-slate-700 font-medium">Billable</span>
                        </label>

                        <label className="flex items-center space-x-2 cursor-pointer text-sm text-blue-600 hover:text-blue-700 font-medium">
                            <Upload className="h-4 w-4" />
                            <span>{proofFile ? proofFile.name : 'Attach proof'}</span>
                            <input
                                type="file"
                                accept="image/*,.pdf"
                                onChange={(e) => setProofFile(e.target.files ? e.target.files[0] : null)}
                                className="hidden"
                            />
                        </label>
                    </div>

                    <div className="pt-4 flex justify-end space-x-3">
                        <button
                            type="button"
                            onClick={onClose}
                            className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 border border-slate-200 rounded-lg transition-colors"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            className="px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg shadow-sm shadow-blue-200 transition-colors flex items-center"
                        >
                            <Save className="h-4 w-4 mr-2" />
                            Save Entry
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
};

export default AddEntryModal;
