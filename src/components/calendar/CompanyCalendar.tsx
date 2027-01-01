import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
    addMonths,
    eachDayOfInterval,
    endOfMonth,
    endOfWeek,
    format,
    isSameDay,
    isSameMonth,
    startOfMonth,
    startOfWeek,
    subMonths,
} from 'date-fns';
import {
    CalendarDays,
    ChevronLeft,
    ChevronRight,
    Clock,
    Edit2,
    MapPin,
    Plus,
    Trash2,
    X,
} from 'lucide-react';
import type { CalendarEvent, CalendarEventType, Project } from '../../types/schema';
import { calendarService } from '../../services/calendarService';
import { pmsService } from '../../services/pmsService';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { cn } from '../../lib/utils';

const EVENT_TYPES: CalendarEventType[] = ['MEETING', 'DEADLINE', 'MILESTONE', 'HOLIDAY', 'COMPANY', 'OTHER'];
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

const EVENT_TYPE_LABELS: Record<CalendarEventType, string> = {
    MEETING: 'Meeting',
    DEADLINE: 'Deadline',
    MILESTONE: 'Milestone',
    HOLIDAY: 'Holiday',
    COMPANY: 'Company',
    OTHER: 'Other',
};

function eventChipClass(eventType: CalendarEventType): string {
    if (eventType === 'DEADLINE') return 'erp-chip-error';
    if (eventType === 'MILESTONE') return 'erp-chip-success';
    if (eventType === 'HOLIDAY') return 'erp-chip-warning';
    if (eventType === 'MEETING') return 'erp-chip-accent';
    return 'erp-chip-neutral';
}

function eventRowAccent(eventType: CalendarEventType): string {
    if (eventType === 'DEADLINE') return 'border-l-error bg-error-soft text-ink';
    if (eventType === 'MILESTONE') return 'border-l-success bg-success-soft text-ink';
    if (eventType === 'HOLIDAY') return 'border-l-signal bg-signal-soft text-ink';
    if (eventType === 'MEETING') return 'border-l-accent bg-accent-soft text-ink';
    return 'border-l-muted-ink bg-paper-2 text-ink';
}

function formatEventTime(evt: CalendarEvent): string {
    if (evt.isAllDay) return 'All day';
    if (evt.startTime && evt.endTime) return `${evt.startTime} – ${evt.endTime}`;
    if (evt.startTime) return evt.startTime;
    return 'Time TBD';
}

function formatReadableDate(dateStr: string): string {
    const [y, m, d] = dateStr.split('-').map(Number);
    if (!y || !m || !d) return dateStr;
    return format(new Date(y, m - 1, d), 'EEEE, d MMMM yyyy');
}

interface EventFormState {
    title: string;
    eventDate: string;
    eventType: CalendarEventType;
    isAllDay: boolean;
    startTime: string;
    endTime: string;
    location: string;
    projectId: string;
    description: string;
}

const emptyForm = (dateStr: string): EventFormState => ({
    title: '',
    eventDate: dateStr,
    eventType: 'MEETING',
    isAllDay: false,
    startTime: '10:00',
    endTime: '11:00',
    location: '',
    projectId: '',
    description: '',
});

interface CompanyCalendarProps {
    compact?: boolean;
    readOnly?: boolean;
}

export const CompanyCalendar: React.FC<CompanyCalendarProps> = ({ compact = false, readOnly = false }) => {
    const { user } = useAuth();
    const location = useLocation();
    const { showToast } = useToast();
    const inAdminPortal = !readOnly && !location.pathname.startsWith('/employee');
    const isAdmin = user?.role === 'ADMIN' && inAdminPortal;

    const [currentMonth, setCurrentMonth] = useState<Date>(() => startOfMonth(new Date()));
    const [events, setEvents] = useState<CalendarEvent[]>([]);
    const [projects, setProjects] = useState<Project[]>([]);
    const [typeFilter, setTypeFilter] = useState<'ALL' | CalendarEventType>('ALL');
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState<string | null>(null);

    // Day details modal
    const [selectedDate, setSelectedDate] = useState<string | null>(null);

    // Add / Edit modal (Admin only)
    const [formOpen, setFormOpen] = useState(false);
    const [editingEvent, setEditingEvent] = useState<CalendarEvent | null>(null);
    const [form, setForm] = useState<EventFormState>(() => emptyForm(format(new Date(), 'yyyy-MM-dd')));
    const [saving, setSaving] = useState(false);

    // Delete confirm dialog (Admin only)
    const [deleteTarget, setDeleteTarget] = useState<CalendarEvent | null>(null);

    const monthKey = format(currentMonth, 'yyyy-MM');
    const gridStart = useMemo(() => startOfWeek(startOfMonth(currentMonth), { weekStartsOn: 1 }), [currentMonth]);
    const gridEnd = useMemo(() => endOfWeek(endOfMonth(currentMonth), { weekStartsOn: 1 }), [currentMonth]);
    const gridDays = useMemo(() => eachDayOfInterval({ start: gridStart, end: gridEnd }), [gridStart, gridEnd]);
    const rangeStartStr = format(gridStart, 'yyyy-MM-dd');
    const rangeEndStr = format(gridEnd, 'yyyy-MM-dd');

    const loadEvents = useCallback(async () => {
        setLoading(true);
        setLoadError(null);
        try {
            const list = await calendarService.listEvents({
                startDate: rangeStartStr,
                endDate: rangeEndStr,
                eventType: typeFilter === 'ALL' ? undefined : typeFilter,
            });
            setEvents(Array.isArray(list) ? list : []);
        } catch (err) {
            setLoadError(err instanceof Error ? err.message : 'Unable to load calendar events');
        } finally {
            setLoading(false);
        }
    }, [rangeStartStr, rangeEndStr, typeFilter]);

    useEffect(() => {
        void loadEvents();
    }, [loadEvents]);

    useEffect(() => {
        if (!isAdmin) return;
        let active = true;
        pmsService
            .listAdminProjects()
            .then(list => {
                if (active) setProjects(Array.isArray(list) ? list : []);
            })
            .catch(() => {
                // Non-blocking: project linking stays optional
            });
        return () => {
            active = false;
        };
    }, [isAdmin]);

    const eventsByDate = useMemo(() => {
        const map = new Map<string, CalendarEvent[]>();
        for (const evt of events) {
            const key = evt.eventDate;
            if (!map.has(key)) map.set(key, []);
            map.get(key)!.push(evt);
        }
        return map;
    }, [events]);

    const selectedDayEvents = useMemo(
        () => (selectedDate ? eventsByDate.get(selectedDate) || [] : []),
        [selectedDate, eventsByDate],
    );

    const monthEventCount = useMemo(
        () => events.filter(evt => evt.eventDate.startsWith(monthKey)).length,
        [events, monthKey],
    );

    const openCreateModal = (dateStr?: string) => {
        if (!isAdmin) return;
        const targetDate = dateStr || selectedDate || format(new Date(), 'yyyy-MM-dd');
        setEditingEvent(null);
        setForm(emptyForm(targetDate));
        setFormOpen(true);
    };

    const openEditModal = (evt: CalendarEvent) => {
        if (!isAdmin) return;
        setEditingEvent(evt);
        setForm({
            title: evt.title,
            eventDate: evt.eventDate,
            eventType: evt.eventType,
            isAllDay: evt.isAllDay,
            startTime: evt.startTime || '10:00',
            endTime: evt.endTime || '',
            location: evt.location || '',
            projectId: evt.projectId || '',
            description: evt.description || '',
        });
        setFormOpen(true);
    };

    const handleSave = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!isAdmin) return;
        if (!form.title.trim()) {
            showToast('Event title is required', 'error');
            return;
        }
        if (!form.eventDate) {
            showToast('Event date is required', 'error');
            return;
        }
        if (!form.isAllDay && form.endTime && !form.startTime) {
            showToast('Start time is required when an end time is set', 'error');
            return;
        }
        if (!form.isAllDay && form.startTime && form.endTime && form.endTime <= form.startTime) {
            showToast('End time must be after start time', 'error');
            return;
        }

        setSaving(true);
        try {
            const payload = {
                title: form.title.trim(),
                eventDate: form.eventDate,
                eventType: form.eventType,
                isAllDay: form.isAllDay,
                startTime: form.isAllDay ? null : form.startTime || null,
                endTime: form.isAllDay ? null : form.endTime || null,
                location: form.location.trim(),
                projectId: form.projectId || null,
                description: form.description.trim(),
            };
            if (editingEvent) {
                await calendarService.updateEvent(editingEvent.id, payload);
                showToast('Calendar event updated', 'success');
            } else {
                await calendarService.createEvent(payload);
                showToast('Calendar event added', 'success');
            }
            setFormOpen(false);
            setEditingEvent(null);
            setSelectedDate(payload.eventDate);
            await loadEvents();
        } catch (err) {
            showToast(err instanceof Error ? err.message : 'Failed to save calendar event', 'error');
        } finally {
            setSaving(false);
        }
    };

    const handleConfirmDelete = async () => {
        if (!isAdmin || !deleteTarget) return;
        try {
            await calendarService.deleteEvent(deleteTarget.id);
            showToast(`Removed event "${deleteTarget.title}"`, 'success');
            setDeleteTarget(null);
            await loadEvents();
        } catch (err) {
            showToast(err instanceof Error ? err.message : 'Failed to delete event', 'error');
            setDeleteTarget(null);
        }
    };

    const today = new Date();
    const maxVisible = compact ? 2 : 3;

    return (
        <div className="erp-panel overflow-hidden">
            {/* Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-b border-rule bg-paper-2/40">
                <div className="flex items-center gap-2.5 min-w-0">
                    <CalendarDays className="w-4 h-4 text-accent shrink-0" />
                    <div className="min-w-0">
                        <h2 className="text-base font-semibold text-ink truncate">
                            {compact ? 'Company Calendar' : format(currentMonth, 'MMMM yyyy')}
                        </h2>
                        <p className="text-xs text-muted-ink">
                            {compact
                                ? `${format(currentMonth, 'MMMM yyyy')} · ${monthEventCount} scheduled event${monthEventCount === 1 ? '' : 's'}`
                                : `${monthEventCount} event${monthEventCount === 1 ? '' : 's'} this month · ${isAdmin ? 'Admin edit access' : 'Read-only view'}`}
                        </p>
                    </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    <div className="inline-flex items-center border border-rule rounded-input overflow-hidden bg-paper">
                        <button
                            type="button"
                            onClick={() => setCurrentMonth(prev => subMonths(prev, 1))}
                            className="p-2 text-ink-2 hover:bg-paper-2 active:bg-paper-3 disabled:opacity-50 transition-colors"
                            aria-label="Previous month"
                        >
                            <ChevronLeft className="w-4 h-4" />
                        </button>
                        <button
                            type="button"
                            onClick={() => setCurrentMonth(startOfMonth(new Date()))}
                            className="px-3 py-1.5 text-xs font-medium text-ink border-x border-rule hover:bg-paper-2 active:bg-paper-3 disabled:opacity-50 transition-colors"
                        >
                            Today
                        </button>
                        <button
                            type="button"
                            onClick={() => setCurrentMonth(prev => addMonths(prev, 1))}
                            className="p-2 text-ink-2 hover:bg-paper-2 active:bg-paper-3 disabled:opacity-50 transition-colors"
                            aria-label="Next month"
                        >
                            <ChevronRight className="w-4 h-4" />
                        </button>
                    </div>

                    <select
                        value={typeFilter}
                        onChange={e => setTypeFilter(e.target.value as 'ALL' | CalendarEventType)}
                        className="erp-select text-xs w-auto"
                        aria-label="Filter events by type"
                    >
                        <option value="ALL">All Types</option>
                        {EVENT_TYPES.map(t => (
                            <option key={t} value={t}>
                                {EVENT_TYPE_LABELS[t]}
                            </option>
                        ))}
                    </select>

                    {compact && (
                        <Link
                            to={inAdminPortal ? '/admin/calendar' : '/employee/calendar'}
                            className="erp-btn erp-btn-secondary text-xs"
                        >
                            Full Calendar
                        </Link>
                    )}

                    {isAdmin && (
                        <button
                            type="button"
                            onClick={() => openCreateModal()}
                            className="erp-btn erp-btn-primary text-xs"
                        >
                            <Plus className="w-3.5 h-3.5" />
                            Add Event
                        </button>
                    )}
                </div>
            </div>

            {loadError ? (
                <div className="p-8 text-center text-sm text-error">{loadError}</div>
            ) : (
                <div className="overflow-x-auto">
                    <div className="min-w-[700px]">
                        {/* Weekday headers */}
                        <div className="grid grid-cols-7 border-b border-rule bg-paper-2">
                            {WEEKDAYS.map(day => (
                                <div
                                    key={day}
                                    className="px-2 py-2 text-xs font-semibold text-muted-ink text-center border-r border-rule last:border-r-0"
                                >
                                    {day}
                                </div>
                            ))}
                        </div>

                        {/* Monthly date cells */}
                        <div className="grid grid-cols-7">
                            {gridDays.map(day => {
                                const dateKey = format(day, 'yyyy-MM-dd');
                                const inMonth = isSameMonth(day, currentMonth);
                                const isToday = isSameDay(day, today);
                                const isSelected = selectedDate === dateKey;
                                const dayEvents = eventsByDate.get(dateKey) || [];
                                const visibleEvents = dayEvents.slice(0, maxVisible);
                                const extraCount = dayEvents.length - visibleEvents.length;

                                return (
                                    <button
                                        key={dateKey}
                                        type="button"
                                        onClick={() => setSelectedDate(dateKey)}
                                        aria-label={`${format(day, 'd MMMM yyyy')}, ${dayEvents.length} event${dayEvents.length === 1 ? '' : 's'}`}
                                        className={cn(
                                            'text-left align-top p-2 border-r border-b border-rule flex flex-col gap-1 transition-colors active:bg-paper-3 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--color-focus)]',
                                            compact ? 'min-h-[96px]' : 'min-h-[120px]',
                                            inMonth ? 'bg-paper hover:bg-paper-2' : 'bg-paper-2/60 text-muted-ink hover:bg-paper-2',
                                            isSelected && 'bg-accent-soft/60',
                                        )}
                                    >
                                        <div className="flex items-center justify-between w-full mb-1">
                                            <span
                                                className={cn(
                                                    'text-xs font-mono tabular-nums font-semibold leading-none inline-flex items-center justify-center',
                                                    isToday
                                                        ? 'h-6 w-6 rounded-input bg-accent text-accent-foreground'
                                                        : inMonth
                                                          ? 'text-ink'
                                                          : 'text-muted-ink',
                                                )}
                                            >
                                                {format(day, 'd')}
                                            </span>
                                            {dayEvents.length > 0 && (
                                                <span className="text-[11px] font-mono text-muted-ink">
                                                    {dayEvents.length}
                                                </span>
                                            )}
                                        </div>

                                        {/* Stacked events under each date */}
                                        <div className="flex flex-col gap-1 w-full min-w-0">
                                            {visibleEvents.map(evt => (
                                                <div
                                                    key={evt.id}
                                                    className={cn(
                                                        'w-full px-1.5 py-1 border-l-2 rounded-sm text-[11px] leading-tight truncate',
                                                        eventRowAccent(evt.eventType),
                                                    )}
                                                    title={`${formatEventTime(evt)} · ${evt.title}`}
                                                >
                                                    <span className="font-mono text-[10px] text-muted-ink mr-1">
                                                        {evt.isAllDay ? 'All day' : evt.startTime || ''}
                                                    </span>
                                                    <span className="font-medium">{evt.title}</span>
                                                </div>
                                            ))}
                                            {extraCount > 0 && (
                                                <div className="text-[11px] font-medium text-accent px-1">
                                                    +{extraCount} more
                                                </div>
                                            )}
                                        </div>
                                    </button>
                                );
                            })}
                        </div>
                    </div>
                </div>
            )}

            {loading && (
                <div className="px-5 py-2 border-t border-rule text-xs text-muted-ink bg-paper-2/40">
                    Updating calendar events…
                </div>
            )}

            {/* Extended Day Details Modal */}
            {selectedDate && (
                <div className="erp-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="day-detail-title">
                    <div className="erp-modal max-w-lg w-full">
                        <div className="flex items-start justify-between gap-3 px-6 py-4 border-b border-rule">
                            <div>
                                <h3 id="day-detail-title" className="text-base font-semibold text-ink">
                                    {formatReadableDate(selectedDate)}
                                </h3>
                                <p className="text-xs text-muted-ink mt-0.5">
                                    {selectedDayEvents.length === 0
                                        ? 'No events scheduled'
                                        : `${selectedDayEvents.length} scheduled event${selectedDayEvents.length === 1 ? '' : 's'}`}
                                    {!isAdmin ? ' · Read-only' : ''}
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setSelectedDate(null)}
                                aria-label="Close day details"
                                className="p-1 text-muted-ink hover:text-ink"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>

                        <div className="p-6 space-y-3">
                            {selectedDayEvents.length === 0 ? (
                                <div className="p-6 text-center bg-paper-2/50 rounded border border-dashed border-rule text-sm text-muted-ink">
                                    No events scheduled on this date.
                                </div>
                            ) : (
                                selectedDayEvents.map(evt => (
                                    <div key={evt.id} className="p-4 border border-rule rounded-input bg-paper space-y-2">
                                        <div className="flex items-start justify-between gap-2">
                                            <div className="space-y-1 min-w-0">
                                                <div className="flex flex-wrap items-center gap-2">
                                                    <h4 className="text-sm font-semibold text-ink">{evt.title}</h4>
                                                    <span className={cn('erp-chip', eventChipClass(evt.eventType))}>
                                                        {EVENT_TYPE_LABELS[evt.eventType]}
                                                    </span>
                                                </div>
                                                <div className="flex flex-wrap items-center gap-3 text-xs text-muted-ink font-mono">
                                                    <span className="inline-flex items-center gap-1">
                                                        <Clock className="w-3.5 h-3.5" />
                                                        {formatEventTime(evt)}
                                                    </span>
                                                    {evt.location && (
                                                        <span className="inline-flex items-center gap-1 font-sans">
                                                            <MapPin className="w-3.5 h-3.5" />
                                                            {evt.location}
                                                        </span>
                                                    )}
                                                </div>
                                            </div>

                                            {isAdmin && (
                                                <div className="inline-flex items-center gap-1 shrink-0">
                                                    <button
                                                        type="button"
                                                        onClick={() => openEditModal(evt)}
                                                        className="p-1.5 rounded text-muted-ink hover:text-accent hover:bg-paper-2"
                                                        title="Edit event"
                                                    >
                                                        <Edit2 className="w-4 h-4" />
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => setDeleteTarget(evt)}
                                                        className="p-1.5 rounded text-muted-ink hover:text-error hover:bg-paper-2"
                                                        title="Delete event"
                                                    >
                                                        <Trash2 className="w-4 h-4" />
                                                    </button>
                                                </div>
                                            )}
                                        </div>

                                        {evt.description && (
                                            <p className="text-xs text-ink-2 leading-relaxed">{evt.description}</p>
                                        )}

                                        {(evt.projectCode || evt.createdByName) && (
                                            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-rule text-[11px] text-muted-ink">
                                                <span>
                                                    {evt.projectCode ? (
                                                        isAdmin && evt.projectId ? (
                                                            <Link
                                                                to={`/admin/projects/${evt.projectId}`}
                                                                className="font-mono text-accent hover:underline"
                                                            >
                                                                {evt.projectCode} · {evt.projectTitle}
                                                            </Link>
                                                        ) : (
                                                            <span className="font-mono">
                                                                {evt.projectCode} · {evt.projectTitle}
                                                            </span>
                                                        )
                                                    ) : (
                                                        'General organization event'
                                                    )}
                                                </span>
                                                {evt.createdByName && <span>Added by {evt.createdByName}</span>}
                                            </div>
                                        )}
                                    </div>
                                ))
                            )}

                            <div className="flex items-center justify-end gap-2 pt-3 border-t border-rule">
                                <button
                                    type="button"
                                    onClick={() => setSelectedDate(null)}
                                    className="erp-btn erp-btn-secondary"
                                >
                                    Close
                                </button>
                                {isAdmin && (
                                    <button
                                        type="button"
                                        onClick={() => openCreateModal(selectedDate)}
                                        className="erp-btn erp-btn-primary"
                                    >
                                        <Plus className="w-4 h-4" />
                                        Add Event on This Day
                                    </button>
                                )}
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* Admin-only Add / Edit Event Modal */}
            {isAdmin && formOpen && (
                <div className="erp-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="event-form-title">
                    <div className="erp-modal max-w-lg w-full">
                        <div className="flex items-center justify-between px-6 py-4 border-b border-rule">
                            <h3 id="event-form-title" className="text-base font-semibold text-ink">
                                {editingEvent ? 'Edit Calendar Event' : 'Add Calendar Event'}
                            </h3>
                            <button
                                type="button"
                                onClick={() => {
                                    setFormOpen(false);
                                    setEditingEvent(null);
                                }}
                                aria-label="Close event form"
                                className="p-1 text-muted-ink hover:text-ink"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>

                        <form onSubmit={handleSave} className="p-6 space-y-4">
                            <div>
                                <label className="block text-xs font-medium text-ink-2 mb-1">
                                    Event Title <span className="text-error">*</span>
                                </label>
                                <input
                                    type="text"
                                    required
                                    value={form.title}
                                    onChange={e => setForm({ ...form, title: e.target.value })}
                                    placeholder="e.g. Client Design Review"
                                    className="erp-input"
                                />
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-xs font-medium text-ink-2 mb-1">
                                        Date <span className="text-error">*</span>
                                    </label>
                                    <input
                                        type="date"
                                        required
                                        value={form.eventDate}
                                        onChange={e => setForm({ ...form, eventDate: e.target.value })}
                                        className="erp-input"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-medium text-ink-2 mb-1">Event Type</label>
                                    <select
                                        value={form.eventType}
                                        onChange={e =>
                                            setForm({ ...form, eventType: e.target.value as CalendarEventType })
                                        }
                                        className="erp-select"
                                    >
                                        {EVENT_TYPES.map(t => (
                                            <option key={t} value={t}>
                                                {EVENT_TYPE_LABELS[t]}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            </div>

                            <label className="flex items-center gap-2 text-xs font-medium text-ink">
                                <input
                                    type="checkbox"
                                    checked={form.isAllDay}
                                    onChange={e => setForm({ ...form, isAllDay: e.target.checked })}
                                />
                                All-day event
                            </label>

                            {!form.isAllDay && (
                                <div className="grid grid-cols-2 gap-4">
                                    <div>
                                        <label className="block text-xs font-medium text-ink-2 mb-1">Start Time</label>
                                        <input
                                            type="time"
                                            value={form.startTime}
                                            onChange={e => setForm({ ...form, startTime: e.target.value })}
                                            className="erp-input font-mono"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-xs font-medium text-ink-2 mb-1">End Time</label>
                                        <input
                                            type="time"
                                            value={form.endTime}
                                            onChange={e => setForm({ ...form, endTime: e.target.value })}
                                            className="erp-input font-mono"
                                        />
                                    </div>
                                </div>
                            )}

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-xs font-medium text-ink-2 mb-1">
                                        Location / Link
                                    </label>
                                    <input
                                        type="text"
                                        value={form.location}
                                        onChange={e => setForm({ ...form, location: e.target.value })}
                                        placeholder="Room B or meeting link"
                                        className="erp-input"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-medium text-ink-2 mb-1">
                                        Linked Project (optional)
                                    </label>
                                    <select
                                        value={form.projectId}
                                        onChange={e => setForm({ ...form, projectId: e.target.value })}
                                        className="erp-select"
                                    >
                                        <option value="">None (organization-wide)</option>
                                        {projects.map(p => (
                                            <option key={p.id} value={p.id}>
                                                {p.projectCode} · {p.title}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            </div>

                            <div>
                                <label className="block text-xs font-medium text-ink-2 mb-1">Description</label>
                                <textarea
                                    rows={3}
                                    value={form.description}
                                    onChange={e => setForm({ ...form, description: e.target.value })}
                                    placeholder="Agenda, deliverables, or meeting notes…"
                                    className="erp-input"
                                />
                            </div>

                            <div className="flex items-center justify-end gap-3 pt-3 border-t border-rule">
                                <button
                                    type="button"
                                    onClick={() => {
                                        setFormOpen(false);
                                        setEditingEvent(null);
                                    }}
                                    className="erp-btn erp-btn-secondary"
                                >
                                    Cancel
                                </button>
                                <button type="submit" disabled={saving} className="erp-btn erp-btn-primary">
                                    {saving ? 'Saving…' : editingEvent ? 'Save Changes' : 'Create Event'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            <ConfirmDialog
                isOpen={Boolean(deleteTarget)}
                title="Delete Calendar Event"
                message={`Remove "${deleteTarget?.title}" scheduled on ${deleteTarget?.eventDate}?`}
                confirmLabel="Delete Event"
                confirmVariant="danger"
                onConfirm={handleConfirmDelete}
                onCancel={() => setDeleteTarget(null)}
            />
        </div>
    );
};
