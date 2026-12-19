import React from 'react';
import { LayoutGrid, List as ListIcon } from 'lucide-react';
import { cn } from '../../../lib/utils';

export type ProjectStatusFilter = 'ALL' | 'ACTIVE' | 'PLANNING' | 'ON_HOLD' | 'COMPLETED' | 'CANCELLED';

interface FilterBarProps {
    currentFilter: ProjectStatusFilter;
    onFilterChange: (filter: ProjectStatusFilter) => void;
    viewMode: 'grid' | 'list';
    onViewModeChange: (mode: 'grid' | 'list') => void;
}

const FilterBar: React.FC<FilterBarProps> = ({
    currentFilter,
    onFilterChange,
    viewMode,
    onViewModeChange
}) => {
    const filters: { label: string, value: ProjectStatusFilter }[] = [
        { label: 'All', value: 'ALL' },
        { label: 'Active', value: 'ACTIVE' },
        { label: 'Planning', value: 'PLANNING' },
        { label: 'On Hold', value: 'ON_HOLD' },
        { label: 'Completed', value: 'COMPLETED' },
        { label: 'Cancelled', value: 'CANCELLED' },
    ];

    return (
        <div className="bg-paper border border-rule rounded-card px-4 py-2.5 mb-6 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1">
                {filters.map((filter) => (
                    <button
                        key={filter.value}
                        type="button"
                        onClick={() => onFilterChange(filter.value)}
                        className={cn(
                            "px-3 py-1.5 text-sm font-medium rounded-input transition-colors",
                            currentFilter === filter.value
                                ? "bg-accent text-accent-foreground"
                                : "text-ink-2 hover:bg-paper-2 hover:text-ink"
                        )}
                    >
                        {filter.label}
                    </button>
                ))}
            </div>

            <div className="flex items-center gap-3 border-l border-rule pl-3">
                <div className="flex items-center bg-paper-2 rounded-input p-0.5 border border-rule">
                    <button
                        type="button"
                        onClick={() => onViewModeChange('grid')}
                        aria-label="Grid view"
                        className={cn(
                            "p-1.5 rounded-input transition-colors",
                            viewMode === 'grid' ? "bg-paper text-accent border border-rule" : "text-muted-ink hover:text-ink"
                        )}
                        title="Grid View"
                    >
                        <LayoutGrid className="h-4 w-4" />
                    </button>
                    <button
                        type="button"
                        onClick={() => onViewModeChange('list')}
                        aria-label="List view"
                        className={cn(
                            "p-1.5 rounded-input transition-colors",
                            viewMode === 'list' ? "bg-paper text-accent border border-rule" : "text-muted-ink hover:text-ink"
                        )}
                        title="List View"
                    >
                        <ListIcon className="h-4 w-4" />
                    </button>
                </div>
            </div>
        </div>
    );
};

export default FilterBar;
