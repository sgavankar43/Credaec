import React, { useState } from 'react';
import { Plus, Edit2, Trash2, DollarSign, FileText, AlertCircle } from 'lucide-react';
import { mockBackend } from '../../../services/mockBackend';
import { useToast } from '../../../hooks/useToast';
import { ConfirmDialog } from '../../ui/ConfirmDialog';
import type { TaskCategory } from '../../../types/schema';

interface CategoryForm {
    name: string;
    isBillable: boolean;
    isNotesRequired: boolean;
    isProofRequired: boolean;
    defaultRate?: number;
}

const emptyForm: CategoryForm = {
    name: '',
    isBillable: true,
    isNotesRequired: false,
    isProofRequired: false
};

const CategoriesSetup: React.FC = () => {
    const { success, error: errorToast } = useToast();
    const [categories, setCategories] = useState<TaskCategory[]>(() => mockBackend.getTaskCategories());
    const [showModal, setShowModal] = useState(false);
    const [editingCategory, setEditingCategory] = useState<TaskCategory | null>(null);
    const [categoryToDelete, setCategoryToDelete] = useState<TaskCategory | null>(null);
    const [form, setForm] = useState<CategoryForm>(emptyForm);

    const refresh = () => setCategories(mockBackend.getTaskCategories());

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
            isProofRequired: category.isProofRequired,
            defaultRate: category.defaultRate
        });
        setShowModal(true);
    };

    const handleSave = () => {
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
            isProofRequired: form.isProofRequired,
            defaultRate: form.defaultRate,
            restrictedToProjects: editingCategory?.restrictedToProjects ?? []
        };

        if (editingCategory) {
            mockBackend.updateTaskCategory(editingCategory.id, payload);
            success(`Category "${name}" updated.`);
        } else {
            mockBackend.addTaskCategory(payload);
            success(`Category "${name}" created.`);
        }
        refresh();
        setShowModal(false);
    };

    const confirmDelete = () => {
        if (!categoryToDelete) return;
        mockBackend.deleteTaskCategory(categoryToDelete.id);
        refresh();
        success(`Category "${categoryToDelete.name}" removed.`);
        setCategoryToDelete(null);
    };

    const renderToggle = (label: string, field: keyof CategoryForm) => (
        <div className="flex items-center justify-between p-3 bg-slate-50 rounded-lg">
            <span className="text-sm font-medium text-slate-700">{label}</span>
            <input
                type="checkbox"
                className="h-5 w-5 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                checked={Boolean(form[field])}
                onChange={e => setForm({ ...form, [field]: e.target.checked })}
            />
        </div>
    );

    return (
        <div className="space-y-6">

            {/* Header */}
            <div className="flex justify-between items-center bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
                <div>
                    <h3 className="text-lg font-semibold text-slate-900">Task Categories</h3>
                    <p className="text-sm text-slate-500">Define the types of work employees can select in timesheets.</p>
                </div>
                <button
                    onClick={openAdd}
                    className="flex items-center px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 text-sm font-medium transition-colors"
                >
                    <Plus className="h-4 w-4 mr-2" />
                    Add Category
                </button>
            </div>

            {/* Categories Table */}
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm">
                <table className="w-full text-left text-sm">
                    <thead className="bg-slate-50 text-slate-500 font-medium border-b border-slate-200">
                        <tr>
                            <th className="px-6 py-4">Category Name</th>
                            <th className="px-6 py-4">Billable Allowed</th>
                            <th className="px-6 py-4">Default Rate</th>
                            <th className="px-6 py-4">Requirements</th>
                            <th className="px-6 py-4 text-right">Actions</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                        {categories.map((cat) => (
                            <tr key={cat.id} className="hover:bg-slate-50">
                                <td className="px-6 py-4">
                                    <div className="font-medium text-slate-900">{cat.name}</div>
                                </td>
                                <td className="px-6 py-4">
                                    <span className={`inline-flex items-center px-2 py-1 rounded-md text-xs font-medium ${cat.isBillable
                                            ? 'bg-emerald-50 text-emerald-700'
                                            : 'bg-slate-100 text-slate-600'
                                        }`}>
                                        {cat.isBillable ? 'Yes' : 'No'}
                                    </span>
                                </td>
                                <td className="px-6 py-4">
                                    {cat.defaultRate !== undefined && cat.defaultRate > 0 ? (
                                        <span className="font-mono text-slate-700">₹{cat.defaultRate}/hr</span>
                                    ) : (
                                        <span className="text-slate-400">—</span>
                                    )}
                                </td>
                                <td className="px-6 py-4">
                                    <div className="flex items-center gap-1.5">
                                        {cat.isNotesRequired && (
                                            <span className="inline-flex items-center px-2 py-1 rounded-md text-xs font-medium bg-blue-50 text-blue-700">
                                                <FileText className="h-3 w-3 mr-1" /> Notes
                                            </span>
                                        )}
                                        {cat.isProofRequired && (
                                            <span className="inline-flex items-center px-2 py-1 rounded-md text-xs font-medium bg-orange-50 text-orange-700">
                                                <AlertCircle className="h-3 w-3 mr-1" /> Proof
                                            </span>
                                        )}
                                        {!cat.isNotesRequired && !cat.isProofRequired && (
                                            <span className="text-slate-400 text-xs">None</span>
                                        )}
                                    </div>
                                </td>
                                <td className="px-6 py-4 text-right">
                                    <div className="flex items-center justify-end space-x-2">
                                        <button
                                            onClick={() => openEdit(cat)}
                                            className="p-1 text-slate-400 hover:text-blue-600 rounded"
                                            title={`Edit ${cat.name}`}
                                        >
                                            <Edit2 className="h-4 w-4" />
                                        </button>
                                        <button
                                            onClick={() => setCategoryToDelete(cat)}
                                            className="p-1 text-slate-400 hover:text-rose-600 rounded"
                                            title={`Delete ${cat.name}`}
                                        >
                                            <Trash2 className="h-4 w-4" />
                                        </button>
                                    </div>
                                </td>
                            </tr>
                        ))}
                        {categories.length === 0 && (
                            <tr>
                                <td colSpan={5} className="px-6 py-12 text-center text-slate-500">
                                    No task categories yet. Click "Add Category" to create one.
                                </td>
                            </tr>
                        )}
                    </tbody>
                </table>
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
                                    className="w-full rounded-lg border-slate-200 focus:ring-2 focus:ring-blue-500"
                                    placeholder="e.g. Site Visit"
                                    value={form.name}
                                    onChange={e => setForm({ ...form, name: e.target.value })}
                                    autoFocus
                                />
                            </div>

                            {renderToggle('Billable?', 'isBillable')}
                            {renderToggle('Require Notes?', 'isNotesRequired')}
                            {renderToggle('Require Proof?', 'isProofRequired')}

                            <div>
                                <label className="block text-sm font-medium text-slate-700 mb-1">
                                    <span className="inline-flex items-center"><DollarSign className="h-4 w-4 mr-1" /> Default Rate Override (optional)</span>
                                </label>
                                <input
                                    type="number"
                                    min="0"
                                    step="0.01"
                                    className="w-full rounded-lg border-slate-200 focus:ring-2 focus:ring-blue-500"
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

export default CategoriesSetup;
