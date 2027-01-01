import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Edit2, Plus, Search, Tag, Trash2, X } from 'lucide-react';
import { pmsService } from '../../services/pmsService';
import { useToast } from '../../hooks/useToast';
import { useRefreshOnFocus } from '../../hooks/useRefreshOnFocus';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import type { TaskCategory, WorkCategory } from '../../types/schema';

interface CategoryFormState {
    name: string;
    workCategory: WorkCategory;
    isNotesRequired: boolean;
    defaultRate: string;
    status: 'ACTIVE' | 'INACTIVE';
}

const EMPTY_FORM: CategoryFormState = {
    name: '',
    workCategory: 'BILLABLE',
    isNotesRequired: false,
    defaultRate: '',
    status: 'ACTIVE',
};

const TaskCategoriesPage: React.FC = () => {
    const { success, error } = useToast();
    const [categories, setCategories] = useState<TaskCategory[]>([]);
    const [searchQuery, setSearchQuery] = useState('');
    const [billingFilter, setBillingFilter] = useState<'ALL' | WorkCategory>('ALL');
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingCategory, setEditingCategory] = useState<TaskCategory | null>(null);
    const [categoryToDelete, setCategoryToDelete] = useState<TaskCategory | null>(null);
    const [form, setForm] = useState<CategoryFormState>(EMPTY_FORM);
    const [saving, setSaving] = useState(false);

    const loadCategories = useCallback(async () => {
        try {
            const list = await pmsService.listTaskCategories({ includeInactive: true });
            setCategories(Array.isArray(list) ? list : []);
        } catch {
            error('Failed to load task categories.');
        }
    }, [error]);

    useEffect(() => {
        loadCategories();
    }, [loadCategories]);

    useRefreshOnFocus(loadCategories);

    const stats = useMemo(() => {
        const total = categories.length;
        const billable = categories.filter((c) => c.isBillable).length;
        const nonBillable = total - billable;
        const notesRequired = categories.filter((c) => c.isNotesRequired).length;
        return { total, billable, nonBillable, notesRequired };
    }, [categories]);

    const filtered = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        return categories.filter((c) => {
            if (billingFilter !== 'ALL' && c.workCategory !== billingFilter) return false;
            if (q && !c.name.toLowerCase().includes(q)) return false;
            return true;
        });
    }, [categories, searchQuery, billingFilter]);

    const openAdd = () => {
        setEditingCategory(null);
        setForm(EMPTY_FORM);
        setIsModalOpen(true);
    };

    const openEdit = (category: TaskCategory) => {
        setEditingCategory(category);
        setForm({
            name: category.name,
            workCategory: category.workCategory,
            isNotesRequired: category.isNotesRequired,
            defaultRate: category.defaultRate !== null && category.defaultRate !== undefined ? String(category.defaultRate) : '',
            status: category.status,
        });
        setIsModalOpen(true);
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        const name = form.name.trim();
        if (!name) return;

        setSaving(true);
        try {
            const rateValue = form.defaultRate.trim() === '' ? null : Number(form.defaultRate);
            const payload = {
                name,
                workCategory: form.workCategory,
                isBillable: form.workCategory === 'BILLABLE',
                isNotesRequired: form.isNotesRequired,
                defaultRate: rateValue,
                status: form.status,
            };

            if (editingCategory) {
                await pmsService.updateTaskCategory(editingCategory.id, payload);
                success(`Category "${name}" updated.`);
            } else {
                await pmsService.createTaskCategory(payload);
                success(`Category "${name}" created.`);
            }
            setIsModalOpen(false);
            await loadCategories();
        } catch (err: unknown) {
            error(err instanceof Error ? err.message : 'Failed to save category.');
        } finally {
            setSaving(false);
        }
    };

    const handleConfirmDelete = async () => {
        if (!categoryToDelete) return;
        try {
            await pmsService.deleteTaskCategory(categoryToDelete.id);
            success(`Category "${categoryToDelete.name}" deleted.`);
            setCategoryToDelete(null);
            await loadCategories();
        } catch {
            error('Failed to delete category.');
        }
    };

    return (
        <div className="erp-page">
            <div className="erp-page-header">
                <div>
                    <h1 className="erp-page-title">Task Categories</h1>
                    <p className="erp-page-subtitle">
                        Manage the task types available in the timer and manual entry forms.
                    </p>
                </div>
                <button type="button" onClick={openAdd} className="erp-btn erp-btn-primary">
                    <Plus className="w-4 h-4" />
                    Add category
                </button>
            </div>

            <div className="erp-ledger">
                <div className="erp-ledger-cell">
                    <span className="erp-ledger-label">Total categories</span>
                    <span className="erp-ledger-value num">{stats.total}</span>
                    <span className="erp-ledger-meta">Available across workspace</span>
                </div>
                <div className="erp-ledger-cell">
                    <span className="erp-ledger-label">Billable tasks</span>
                    <span className="erp-ledger-value num text-success">{stats.billable}</span>
                    <span className="erp-ledger-meta">Shown under Billable</span>
                </div>
                <div className="erp-ledger-cell">
                    <span className="erp-ledger-label">Non-billable tasks</span>
                    <span className="erp-ledger-value num">{stats.nonBillable}</span>
                    <span className="erp-ledger-meta">Shown under Non-billable</span>
                </div>
                <div className="erp-ledger-cell">
                    <span className="erp-ledger-label">Notes required</span>
                    <span className="erp-ledger-value num text-accent">{stats.notesRequired}</span>
                    <span className="erp-ledger-meta">Require details when logged</span>
                </div>
            </div>

            <div className="erp-panel p-4 flex flex-wrap items-end gap-3">
                <div className="flex-1 min-w-[220px] max-w-md">
                    <label htmlFor="tc-search" className="block text-xs font-medium text-muted-ink mb-1">
                        Search
                    </label>
                    <div className="relative">
                        <Search className="w-3.5 h-3.5 text-muted-ink pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2" />
                        <input
                            id="tc-search"
                            type="text"
                            placeholder="Search task categories…"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            className="erp-input pl-8"
                        />
                    </div>
                </div>

                <div className="w-48">
                    <label htmlFor="tc-billing" className="block text-xs font-medium text-muted-ink mb-1">
                        Billing category
                    </label>
                    <select
                        id="tc-billing"
                        value={billingFilter}
                        onChange={(e) => setBillingFilter(e.target.value as 'ALL' | WorkCategory)}
                        className="erp-select"
                    >
                        <option value="ALL">All categories</option>
                        <option value="BILLABLE">Billable</option>
                        <option value="NON_BILLABLE">Non-billable</option>
                    </select>
                </div>
            </div>

            <div className="erp-panel overflow-hidden">
                <div className="overflow-x-auto">
                    <table className="erp-table">
                        <thead>
                            <tr>
                                <th>Task category</th>
                                <th>Billing category</th>
                                <th>Notes requirement</th>
                                <th className="text-right">Rate override</th>
                                <th className="text-right">Logs</th>
                                <th>Status</th>
                                <th className="text-right">Actions</th>
                            </tr>
                        </thead>
                        <tbody>
                            {filtered.length > 0 ? (
                                filtered.map((cat) => (
                                    <tr key={cat.id}>
                                        <td>
                                            <div className="flex items-center gap-2.5">
                                                <div className="h-8 w-8 rounded-input bg-paper-2 border border-rule flex items-center justify-center shrink-0">
                                                    <Tag className="w-3.5 h-3.5 text-accent" />
                                                </div>
                                                <span className="font-medium text-ink">{cat.name}</span>
                                            </div>
                                        </td>
                                        <td>
                                            <span className={`erp-chip ${cat.isBillable ? 'erp-chip-success' : 'erp-chip-neutral'}`}>
                                                {cat.isBillable ? 'Billable' : 'Non-billable'}
                                            </span>
                                        </td>
                                        <td>
                                            {cat.isNotesRequired ? (
                                                <span className="erp-chip erp-chip-warning">Required</span>
                                            ) : (
                                                <span className="text-xs text-muted-ink">Optional</span>
                                            )}
                                        </td>
                                        <td className="text-right font-mono text-ink-2 num">
                                            {cat.defaultRate !== null && cat.defaultRate > 0
                                                ? `${cat.defaultRate.toFixed(2)} / hr`
                                                : '—'}
                                        </td>
                                        <td className="text-right font-mono text-muted-ink num">
                                            {cat.usageCount ?? 0}
                                        </td>
                                        <td>
                                            <span className={`erp-chip ${cat.status === 'ACTIVE' ? 'erp-chip-accent' : 'erp-chip-neutral'}`}>
                                                {cat.status === 'ACTIVE' ? 'Active' : 'Inactive'}
                                            </span>
                                        </td>
                                        <td className="text-right whitespace-nowrap">
                                            <div className="inline-flex items-center gap-1">
                                                <button
                                                    type="button"
                                                    onClick={() => openEdit(cat)}
                                                    className="p-1.5 rounded-input text-muted-ink hover:text-accent hover:bg-paper-3 transition-colors"
                                                    title="Edit category"
                                                >
                                                    <Edit2 className="w-4 h-4" />
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => setCategoryToDelete(cat)}
                                                    className="p-1.5 rounded-input text-muted-ink hover:text-error hover:bg-paper-3 transition-colors"
                                                    title="Delete category"
                                                >
                                                    <Trash2 className="w-4 h-4" />
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                ))
                            ) : (
                                <tr>
                                    <td colSpan={7} className="text-center py-12 text-muted-ink">
                                        <Tag className="w-8 h-8 mx-auto mb-2 opacity-30" />
                                        <p className="text-sm font-medium text-ink">No task categories found</p>
                                        <p className="text-xs mt-1">
                                            {categories.length === 0
                                                ? 'Create your first category so employees can select it while logging time.'
                                                : 'Try adjusting your search or filter.'}
                                        </p>
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
                <div className="px-4 py-3 bg-paper-2 border-t border-rule text-xs text-muted-ink">
                    Only administrators can manage task categories. Employees select active categories from this list across Live Timer, Manual Entry, and Project Workspace dropdowns, and each category&apos;s billing classification and notes requirement are enforced automatically.
                </div>
            </div>

            {isModalOpen && (
                <div className="erp-modal-backdrop" onClick={() => setIsModalOpen(false)}>
                    <div className="erp-modal w-full max-w-md" onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center justify-between px-6 py-4 border-b border-rule">
                            <h2 className="text-base font-semibold text-ink">
                                {editingCategory ? 'Edit task category' : 'Add task category'}
                            </h2>
                            <button
                                type="button"
                                onClick={() => setIsModalOpen(false)}
                                aria-label="Close modal"
                                className="p-1.5 rounded-input text-muted-ink hover:text-ink hover:bg-paper-2 transition-colors"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>

                        <form onSubmit={handleSubmit} className="p-6 space-y-4">
                            <div>
                                <label htmlFor="tc-name" className="block text-xs font-medium text-ink-2 mb-1">
                                    Category name <span className="text-error">*</span>
                                </label>
                                <input
                                    id="tc-name"
                                    type="text"
                                    required
                                    autoFocus
                                    placeholder="e.g. Site Visit"
                                    value={form.name}
                                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                                    className="erp-input"
                                />
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <div>
                                    <label htmlFor="tc-cat" className="block text-xs font-medium text-ink-2 mb-1">
                                        Billing category
                                    </label>
                                    <select
                                        id="tc-cat"
                                        value={form.workCategory}
                                        onChange={(e) =>
                                            setForm({ ...form, workCategory: e.target.value as WorkCategory })
                                        }
                                        className="erp-select"
                                    >
                                        <option value="BILLABLE">Billable</option>
                                        <option value="NON_BILLABLE">Non-billable</option>
                                    </select>
                                </div>

                                <div>
                                    <label htmlFor="tc-status" className="block text-xs font-medium text-ink-2 mb-1">
                                        Status
                                    </label>
                                    <select
                                        id="tc-status"
                                        value={form.status}
                                        onChange={(e) =>
                                            setForm({ ...form, status: e.target.value as 'ACTIVE' | 'INACTIVE' })
                                        }
                                        className="erp-select"
                                    >
                                        <option value="ACTIVE">Active</option>
                                        <option value="INACTIVE">Inactive</option>
                                    </select>
                                </div>
                            </div>

                            <div>
                                <label htmlFor="tc-rate" className="block text-xs font-medium text-ink-2 mb-1">
                                    Default rate override (optional)
                                </label>
                                <input
                                    id="tc-rate"
                                    type="number"
                                    min="0"
                                    step="0.01"
                                    placeholder="Leave blank for standard rate"
                                    value={form.defaultRate}
                                    onChange={(e) => setForm({ ...form, defaultRate: e.target.value })}
                                    className="erp-input"
                                />
                            </div>

                            <label className="flex items-center justify-between gap-3 p-3 bg-paper-2 border border-rule rounded-input cursor-pointer">
                                <div>
                                    <span className="text-sm font-medium text-ink block">Require notes</span>
                                    <span className="text-xs text-muted-ink">
                                        Require employees to enter task details when logging this category.
                                    </span>
                                </div>
                                <input
                                    type="checkbox"
                                    checked={form.isNotesRequired}
                                    onChange={(e) => setForm({ ...form, isNotesRequired: e.target.checked })}
                                    className="h-4 w-4 rounded border-rule-2 text-accent focus:ring-focus"
                                />
                            </label>

                            <div className="pt-2 flex justify-end gap-2 border-t border-rule">
                                <button
                                    type="button"
                                    onClick={() => setIsModalOpen(false)}
                                    className="erp-btn erp-btn-secondary"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    disabled={saving || !form.name.trim()}
                                    className="erp-btn erp-btn-primary"
                                >
                                    {saving ? 'Saving…' : editingCategory ? 'Save changes' : 'Create category'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            <ConfirmDialog
                isOpen={Boolean(categoryToDelete)}
                title="Delete task category"
                message={
                    <>
                        Are you sure you want to delete <strong>{categoryToDelete?.name}</strong>? Existing time logs
                        will be kept, but this category will no longer appear in timer or manual entry forms.
                    </>
                }
                confirmLabel="Delete"
                confirmVariant="danger"
                onConfirm={handleConfirmDelete}
                onCancel={() => setCategoryToDelete(null)}
            />
        </div>
    );
};

export default TaskCategoriesPage;
