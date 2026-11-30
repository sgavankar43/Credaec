import React, { useState, useEffect } from 'react';
import { Plus, Search, Check, X, Tag, DollarSign, FileText, Trash2, Edit2 } from 'lucide-react';
import { apiClient } from '../../services/apiClient';
import { useToast } from '../../hooks/useToast';
import { useRefreshOnFocus } from '../../hooks/useRefreshOnFocus';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import type { TaskCategory } from '../../types/schema';

interface CategoryForm {
    name: string;
    isBillable: boolean;
    isNotesRequired: boolean;
    defaultRate?: number;
}

const emptyForm: CategoryForm = {
    name: '',
    isBillable: true,
    isNotesRequired: false
};

const TaskListPage: React.FC = () => {
    const { success, error: errorToast } = useToast();
    const [categories, setCategories] = useState<TaskCategory[]>([]);
    const [searchTerm, setSearchTerm] = useState('');
    const [showModal, setShowModal] = useState(false);
    const [editingCategory, setEditingCategory] = useState<TaskCategory | null>(null);
    const [categoryToDelete, setCategoryToDelete] = useState<TaskCategory | null>(null);
    const [form, setForm] = useState<CategoryForm>(emptyForm);

    const refresh = () => {
        apiClient.get<TaskCategory[]>('/categories').then(setCategories).catch(() => {});
    };

    useEffect(() => {
        refresh();
    }, []);

    useRefreshOnFocus(refresh);

    const openAdd = () => {
        setEditingCategory(null);
        setForm(emptyForm);
        setShowModal(true);
    };

    const openEdit = (category: TaskCategory) => {
        setEditingCategory(category);
        setForm({
            name: category.name,
            isBillable: category.isBillable,
            isNotesRequired: category.isNotesRequired,
            defaultRate: category.defaultRate
        });
        setShowModal(true);
    };

    const handleSave = async () => {
        const name = form.name.trim();
        if (!name) return;
        if (categories.some(c => c.name.toLowerCase() === name.toLowerCase() && c.id !== editingCategory?.id)) {
            errorToast(`A category named "${name}" already exists.`);
            return;
        }

        const payload = {
            name,
            isBillable: form.isBillable,
            isNotesRequired: form.isNotesRequired,
            defaultRate: form.defaultRate,
            restrictedToProjects: editingCategory?.restrictedToProjects ?? []
        };

        if (editingCategory) {
            await apiClient.put(`/categories/${editingCategory.id}`, payload);
            success(`Category "${name}" updated.`);
        } else {
            await apiClient.post('/categories', payload);
            success(`Category "${name}" created.`);
        }
        refresh();
        setShowModal(false);
    };

    const confirmDelete = async () => {
        if (!categoryToDelete) return;
        await apiClient.delete(`/categories/${categoryToDelete.id}`);
        refresh();
        success(`Category "${categoryToDelete.name}" removed.`);
        setCategoryToDelete(null);
    };

    const filtered = categories.filter(c => c.name.toLowerCase().includes(searchTerm.toLowerCase()));

    return (
        <div className="space-y-6 animate-in fade-in duration-500">
            {/* Page Header */}
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div>
                    <h1 className="text-3xl font-bold tracking-tight text-slate-900 font-sans">Task Categories</h1>
                    <p className="text-slate-500 mt-1">Manage the types of work your team tracks time against.</p>
                </div>

                <button
                    onClick={openAdd}
                    className="flex items-center px-4 py-2.5 bg-blue-600 rounded-lg text-sm font-medium text-white hover:bg-blue-700 transition-colors shadow-sm"
                >
                    <Plus className="h-4 w-4 mr-2" />
                    Add Category
                </button>
            </div>

            {/* Search */}
            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
                <div className="relative max-w-md">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                    <input
                        type="text"
                        placeholder="Search categories..."
                        className="w-full pl-10 pr-4 py-2.5 border border-slate-200 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                    />
                </div>
            </div>

            {/* Categories Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
                {filtered.map((category) => (
                    <div key={category.id} className="bg-white border border-slate-200 rounded-xl shadow-sm hover:shadow-md transition-shadow flex flex-col">
                        {/* Card Header */}
                        <div className="flex items-start justify-between p-5 pb-3">
                            <div className="flex items-center gap-3">
                                <div className="w-10 h-10 bg-blue-50 rounded-lg flex items-center justify-center">
                                    <Tag className="h-5 w-5 text-blue-600" />
                                </div>
                                <h3 className="text-base font-semibold text-slate-900 leading-tight">{category.name}</h3>
                            </div>
                        </div>

                        {/* Properties */}
                        <div className="px-5 pb-3 space-y-2.5 flex-1">
                            <div className="flex items-center justify-between">
                                <span className="text-sm text-slate-500 flex items-center gap-2">
                                    <DollarSign className="h-4 w-4 text-slate-400" />
                                    Billable Project
                                </span>
                                <span className={`text-xs font-semibold px-2.5 py-1 rounded-full ${
                                    category.isBillable
                                        ? 'bg-emerald-50 text-emerald-700'
                                        : 'bg-slate-100 text-slate-500'
                                }`}>
                                    {category.isBillable ? 'Yes' : 'Non-Billable'}
                                </span>
                            </div>

                            {category.defaultRate !== undefined && category.defaultRate > 0 && (
                                <div className="flex items-center justify-between">
                                    <span className="text-sm text-slate-500 flex items-center gap-2">
                                        <DollarSign className="h-4 w-4 text-slate-400" />
                                        Rate Override
                                    </span>
                                    <span className="text-xs font-semibold text-slate-700 bg-slate-50 px-2.5 py-1 rounded-full">
                                        ₹{category.defaultRate}/hr
                                    </span>
                                </div>
                            )}

                            <div className="flex items-center justify-between">
                                <span className="text-sm text-slate-500 flex items-center gap-2">
                                    <FileText className="h-4 w-4 text-slate-400" />
                                    Notes Required
                                </span>
                                {category.isNotesRequired ? (
                                    <Check className="h-5 w-5 text-emerald-500" />
                                ) : (
                                    <X className="h-5 w-5 text-slate-300" />
                                )}
                            </div>
                        </div>

                        {/* Action Buttons — always visible */}
                        <div className="border-t border-slate-100 px-5 py-3 flex items-center justify-end gap-2">
                            <button
                                onClick={() => openEdit(category)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                            >
                                <Edit2 className="h-3.5 w-3.5" />
                                Edit
                            </button>
                            <button
                                onClick={() => setCategoryToDelete(category)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
                            >
                                <Trash2 className="h-3.5 w-3.5" />
                                Delete
                            </button>
                        </div>
                    </div>
                ))}

                {/* Add New Card */}
                <button
                    onClick={openAdd}
                    className="border-2 border-dashed border-slate-300 rounded-xl p-6 hover:border-blue-400 hover:bg-blue-50/50 transition-all flex flex-col items-center justify-center min-h-[220px] group"
                >
                    <div className="w-12 h-12 bg-slate-100 group-hover:bg-blue-100 rounded-full flex items-center justify-center mb-3 transition-colors">
                        <Plus className="h-6 w-6 text-slate-400 group-hover:text-blue-600 transition-colors" />
                    </div>
                    <span className="text-sm font-medium text-slate-600 group-hover:text-blue-600 transition-colors">
                        Create New Category
                    </span>
                </button>

                {filtered.length === 0 && categories.length > 0 && (
                    <div className="col-span-full text-center py-8 text-slate-500 text-sm">
                        No categories match "{searchTerm}".
                    </div>
                )}

                {categories.length === 0 && (
                    <div className="col-span-full text-center py-12 text-slate-500">
                        No task categories yet. Click "Add Category" to create one.
                    </div>
                )}
            </div>

            <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 text-sm text-slate-600">
                <p><strong>Note:</strong> Employees cannot create categories. Only Admins can manage this list to ensure data consistency.</p>
            </div>

            {/* Add / Edit Modal */}
            {showModal && (
                <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
                    <div className="bg-white rounded-xl shadow-xl w-full max-w-md p-6">
                        <h2 className="text-xl font-bold text-slate-900 mb-4">
                            {editingCategory ? 'Edit Category' : 'Add Task Category'}
                        </h2>

                        <div className="space-y-4">
                            <div>
                                <label className="block text-sm font-medium text-slate-700 mb-1">Category Name</label>
                                <input
                                    type="text"
                                    className="w-full rounded-lg border border-slate-200 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
                                    placeholder="e.g. Site Visit"
                                    value={form.name}
                                    onChange={e => setForm({ ...form, name: e.target.value })}
                                    autoFocus
                                />
                            </div>

                            <div className="grid grid-cols-2 gap-3">
                                <label className="flex items-center justify-between p-3 bg-slate-50 rounded-lg cursor-pointer">
                                    <span className="text-sm font-medium text-slate-700">Billable?</span>
                                    <input
                                        type="checkbox"
                                        className="h-5 w-5 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                                        checked={form.isBillable}
                                        onChange={e => setForm({ ...form, isBillable: e.target.checked })}
                                    />
                                </label>
                                <label className="flex items-center justify-between p-3 bg-slate-50 rounded-lg cursor-pointer">
                                    <span className="text-sm font-medium text-slate-700">Require Notes?</span>
                                    <input
                                        type="checkbox"
                                        className="h-5 w-5 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                                        checked={form.isNotesRequired}
                                        onChange={e => setForm({ ...form, isNotesRequired: e.target.checked })}
                                    />
                                </label>
                            </div>

                            <div>
                                <label className="block text-sm font-medium text-slate-700 mb-1">
                                    <span className="inline-flex items-center"><DollarSign className="h-4 w-4 mr-1" /> Default Rate Override (optional)</span>
                                </label>
                                <input
                                    type="number"
                                    min="0"
                                    step="0.01"
                                    className="w-full rounded-lg border border-slate-200 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
                                    placeholder="e.g. 85"
                                    value={form.defaultRate ?? ''}
                                    onChange={e => setForm({
                                        ...form,
                                        defaultRate: e.target.value === '' ? undefined : Number(e.target.value)
                                    })}
                                />
                                <p className="text-xs text-slate-400 mt-1">Leave blank to use the employee's standard rate.</p>
                            </div>
                        </div>

                        <div className="mt-6 flex justify-end space-x-3">
                            <button
                                onClick={() => setShowModal(false)}
                                className="px-4 py-2 text-slate-600 hover:bg-slate-100 rounded-lg font-medium"
                            >
                                Cancel
                            </button>
                            <button
                                onClick={handleSave}
                                disabled={!form.name.trim()}
                                className="px-4 py-2 bg-blue-600 text-white rounded-lg font-medium hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                                {editingCategory ? 'Save Changes' : 'Create Category'}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Delete Confirmation */}
            <ConfirmDialog
                isOpen={!!categoryToDelete}
                title="Delete Category"
                message={<>Are you sure you want to delete <strong>{categoryToDelete?.name}</strong>? Existing timesheet entries will keep their history, but this category will no longer be selectable.</>}
                confirmLabel="Delete"
                confirmVariant="danger"
                onConfirm={confirmDelete}
                onCancel={() => setCategoryToDelete(null)}
            />
        </div>
    );
};

export default TaskListPage;
