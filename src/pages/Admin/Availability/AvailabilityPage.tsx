import React, { useState, useEffect } from 'react';
import { Calendar as CalendarIcon, List } from 'lucide-react';
import { format } from 'date-fns';
import { cn } from '../../../lib/utils';
import type { AvailabilityEvent } from '../../../types/schema';
import { mockBackend } from '../../../services/mockBackend';
import { downloadCsv, csvEscape } from '../../../services/reportData';
import { useToast } from '../../../hooks/useToast';
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog';
import AvailabilityHeader from '../../../components/admin/availability/AvailabilityHeader';
import AvailabilityStats from '../../../components/admin/availability/AvailabilityStats';
import AvailabilityCalendar from '../../../components/admin/availability/AvailabilityCalendar';
import AvailabilityList from '../../../components/admin/availability/AvailabilityList';
import AddHolidayModal from '../../../components/admin/availability/AddHolidayModal';
import MarkLeaveModal from '../../../components/admin/availability/MarkLeaveModal';


const AvailabilityPage: React.FC = () => {
    const { success } = useToast();
    const [events, setEvents] = useState<AvailabilityEvent[]>([]);
    const [viewMode, setViewMode] = useState<'CALENDAR' | 'LIST'>('CALENDAR');
    const [isAddHolidayOpen, setIsAddHolidayOpen] = useState(false);
    const [isMarkLeaveOpen, setIsMarkLeaveOpen] = useState(false);
    const [editingEvent, setEditingEvent] = useState<AvailabilityEvent | null>(null);
    const [eventToDelete, setEventToDelete] = useState<AvailabilityEvent | null>(null);
    const [eventDetail, setEventDetail] = useState<AvailabilityEvent | null>(null);

    useEffect(() => {
        // Load initial data
        const data = mockBackend.getAvailabilityEvents();
        setEvents(data);
    }, []);

    const handleAddHoliday = (data: Omit<AvailabilityEvent, 'id' | 'createdAt'>) => {
        if (editingEvent) {
            const updated = mockBackend.updateAvailabilityEvent(editingEvent.id, data);
            if (updated) {
                setEvents(prev => prev.map(e => (e.id === updated.id ? updated : e)));
                success(`Holiday "${data.title}" updated.`);
            }
            setEditingEvent(null);
        } else {
            const newEvent = mockBackend.addAvailabilityEvent(data);
            setEvents(prev => [...prev, newEvent]);
            success(`Holiday "${data.title}" added.`);
        }
    };

    const handleMarkLeave = (data: Omit<AvailabilityEvent, 'id' | 'createdAt'>) => {
        if (editingEvent) {
            const updated = mockBackend.updateAvailabilityEvent(editingEvent.id, data);
            if (updated) {
                setEvents(prev => prev.map(e => (e.id === updated.id ? updated : e)));
                success(`Leave for ${data.title} updated.`);
            }
            setEditingEvent(null);
        } else {
            const newEvent = mockBackend.addAvailabilityEvent(data);
            setEvents(prev => [...prev, newEvent]);
            success(`Leave marked for ${data.title}.`);
        }
    };

    const handleEditEvent = (event: AvailabilityEvent) => {
        setEditingEvent(event);
        if (event.type === 'HOLIDAY') {
            setIsAddHolidayOpen(true);
        } else {
            setIsMarkLeaveOpen(true);
        }
    };

    const handleRefresh = () => {
        setEvents(mockBackend.getAvailabilityEvents());
        success('Availability data refreshed.');
    };

    const handleExport = () => {
        const rows: (string | number)[][] = [
            ['Type', 'Title', 'Employee ID', 'Start Date', 'End Date', 'Sub Type', 'Notes', 'Created By'],
            ...events.map(e => [e.type, e.title, e.resourceId || '', e.startDate, e.endDate, e.subType || '', e.notes || '', e.createdBy || ''])
        ];
        const csv = rows.map(r => r.map(csvEscape).join(',')).join('\n');
        downloadCsv(`team_availability_${format(new Date(), 'yyyy-MM-dd')}.csv`, csv);
        success('Availability data exported as CSV.');
    };

    const handleDeleteEvent = (id: string) => {
        const event = events.find(e => e.id === id);
        if (event) {
            setEventToDelete(event);
        }
    };

    const confirmDeleteEvent = () => {
        if (eventToDelete) {
            mockBackend.deleteAvailabilityEvent(eventToDelete.id);
            setEvents(prev => prev.filter(e => e.id !== eventToDelete.id));
            success(`Event "${eventToDelete.title}" deleted.`);
        }
        setEventToDelete(null);
    };

    return (
        <div className="space-y-6">
            <AvailabilityHeader
                onAddHoliday={() => { setEditingEvent(null); setIsAddHolidayOpen(true); }}
                onMarkLeave={() => { setEditingEvent(null); setIsMarkLeaveOpen(true); }}
                onRefresh={handleRefresh}
                onExport={handleExport}
            />

            <AvailabilityStats events={events} totalEmployees={mockBackend.getUsers().length} />

            {/* View Toggle Tabs */}
            <div className="flex space-x-1 bg-slate-100 p-1 rounded-lg w-fit mb-4">
                <button
                    onClick={() => setViewMode('CALENDAR')}
                    className={cn(
                        "flex items-center px-3 py-1.5 text-sm font-medium rounded-md transition-all",
                        viewMode === 'CALENDAR'
                            ? "bg-white text-slate-900 shadow-sm"
                            : "text-slate-500 hover:text-slate-700"
                    )}
                >
                    <CalendarIcon className="h-4 w-4 mr-2" />
                    Calendar View
                </button>
                <button
                    onClick={() => setViewMode('LIST')}
                    className={cn(
                        "flex items-center px-3 py-1.5 text-sm font-medium rounded-md transition-all",
                        viewMode === 'LIST'
                            ? "bg-white text-slate-900 shadow-sm"
                            : "text-slate-500 hover:text-slate-700"
                    )}
                >
                    <List className="h-4 w-4 mr-2" />
                    List View
                </button>
            </div>

            {/* Main Content Area */}
            {viewMode === 'CALENDAR' ? (
                <AvailabilityCalendar
                    events={events}
                    onEventClick={(event) => setEventDetail(event)}
                />
            ) : (
                <AvailabilityList
                    events={events}
                    onEdit={handleEditEvent}
                    onDelete={handleDeleteEvent}
                />
            )}

            {/* Modals */}
            <AddHolidayModal
                key={`holiday-${editingEvent?.id || 'new'}`}
                isOpen={isAddHolidayOpen}
                onClose={() => { setIsAddHolidayOpen(false); setEditingEvent(null); }}
                onSave={handleAddHoliday}
                initialEvent={editingEvent}
            />

            <MarkLeaveModal
                key={`leave-${editingEvent?.id || 'new'}`}
                isOpen={isMarkLeaveOpen}
                onClose={() => { setIsMarkLeaveOpen(false); setEditingEvent(null); }}
                onSave={handleMarkLeave}
                initialEvent={editingEvent}
            />

            <ConfirmDialog
                isOpen={!!eventToDelete}
                title="Delete Event"
                message={eventToDelete ? `Are you sure you want to delete "${eventToDelete.title}"? This action cannot be undone.` : ''}
                confirmLabel="Delete"
                confirmVariant="danger"
                onConfirm={confirmDeleteEvent}
                onCancel={() => setEventToDelete(null)}
            />

            <ConfirmDialog
                isOpen={!!eventDetail}
                title={eventDetail?.title || 'Event Details'}
                message={eventDetail ? `${eventDetail.type}${eventDetail.notes ? ` — ${eventDetail.notes}` : ''}` : ''}
                confirmLabel="Close"
                cancelLabel="Close"
                onConfirm={() => setEventDetail(null)}
                onCancel={() => setEventDetail(null)}
            />
        </div>
    );
};

export default AvailabilityPage;
