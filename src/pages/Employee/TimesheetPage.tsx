import React, { useState, useEffect, useMemo } from 'react';
import AddEntryModal from '../../components/employee/timesheet/AddEntryModal';
import TimesheetHeader from '../../components/employee/timesheet/TimesheetHeader';
import StatusBanner from '../../components/employee/timesheet/StatusBanner';
import type { TimesheetStatus } from '../../components/employee/timesheet/StatusBanner';
import WeeklyGrid from '../../components/employee/timesheet/WeeklyGrid';
import type { DayStats } from '../../components/employee/timesheet/WeeklyGrid';
import DailyEntriesTable from '../../components/employee/timesheet/DailyEntriesTable';
import type { TimeEntryRow } from '../../components/employee/timesheet/DailyEntriesTable';
import { WeeklySummaryCard, ValidationChecklist } from '../../components/employee/timesheet/TimesheetSidebar';
import SubmitModal from '../../components/employee/timesheet/SubmitModal';
import { useAuth } from '../../hooks/useAuth';
import { useRefreshOnFocus } from '../../hooks/useRefreshOnFocus';
import { apiClient } from '../../services/apiClient';
import { formatDuration, durationToSeconds } from '../../lib/duration';
import type { TimeEntry, TaskCategory, Project } from '../../types/schema';
import { useLocation } from 'react-router-dom';
import { format, startOfWeek, addDays, isSameDay, parseISO } from 'date-fns';

const TimesheetPage: React.FC = () => {
    const { user } = useAuth();

    // 1. Data State
    const [selectedDate, setSelectedDate] = useState(format(new Date(), 'yyyy-MM-dd'));
    const [isSubmitModalOpen, setIsSubmitModalOpen] = useState(false);
    const [isAddEntryModalOpen, setIsAddEntryModalOpen] = useState(false);
    const [entries, setEntries] = useState<TimeEntry[]>([]);
    const [categories, setCategories] = useState<TaskCategory[]>([]);
    const [projects, setProjects] = useState<Project[]>([]);

    const location = useLocation();

    // 2. Load User Data
    useEffect(() => {
        if (user) {
            apiClient.get<TimeEntry[]>(`/entries?userId=${user.id}`).then(setEntries).catch(() => {});
            apiClient.get<TaskCategory[]>('/categories').then(setCategories).catch(() => {});
            apiClient.get<Project[]>('/projects').then(setProjects).catch(() => {});
        }
    }, [user]);

    // Handle incoming navigation state for "Manual Entry"
    useEffect(() => {
        if (location.state?.openAddEntry) {
            // Check if we have an AddEntryModal, if not, just log or show alert for now
            // Ideally toggle a state: setIsAddEntryModalOpen(true);
            console.log("Auto-opening Add Entry Modal");
            // setIsAddEntryModalOpen(true); // TODO: Implement AddEntryModal
        }
    }, [location]);

    // 3. Calculate Week Stats
    const weekStart = startOfWeek(parseISO(selectedDate), { weekStartsOn: 1 }); // Monday start
    const weekStats: DayStats[] = useMemo(() => {
        return Array.from({ length: 7 }).map((_, i) => {
            const date = addDays(weekStart, i);
            const dateStr = format(date, 'yyyy-MM-dd');

            // Filter entries for this day
            const dayEntries = entries.filter(e => e.date === dateStr);

            const totalHours = dayEntries.reduce((sum, e) => sum + durationToSeconds(e) / 3600, 0);
            const billableHours = dayEntries.filter(e => e.isBillable).reduce((sum, e) => sum + durationToSeconds(e) / 3600, 0);

            return {
                date: dateStr,
                dayName: format(date, 'EEE'),
                totalHours,
                billableHours,
                nonBillableHours: totalHours - billableHours,
                isToday: isSameDay(date, new Date())
            };
        });
    }, [entries, weekStart]); // Re-calc when entries or selected week changes

    // 4. Get Current Day Entries for Table
    const currentDayEntries: TimeEntryRow[] = useMemo(() => {
        const dayEntries = entries.filter(e => e.date === selectedDate);
        const formatTime = (iso?: string) => {
            if (!iso) return '--:--';
            try {
                return format(parseISO(iso), 'hh:mm a');
            } catch {
                return '--:--';
            }
        };
        return dayEntries.map(e => ({
            id: e.id,
            startTime: formatTime(e.startTime),
            endTime: formatTime(e.endTime),
            duration: formatDuration(durationToSeconds(e)),
            project: projects.find(p => p.id === e.projectId)?.name || 'Unknown Project',
            category: categories.find(c => c.id === e.categoryId)?.name || e.categoryId,
            notes: e.description,
            isBillable: e.isBillable,
            status: e.status
        }));
    }, [entries, selectedDate, categories, projects]);

    // 5. Logic
    const weekDates = weekStats.map(d => d.date);
    const totalWeekHours = weekStats.reduce((acc, curr) => acc + curr.totalHours, 0);
    const billableWeekHours = weekStats.reduce((acc, curr) => acc + curr.billableHours, 0);

    // The week status is derived from the entries themselves, not a local guess.
    const derivedStatus: TimesheetStatus = useMemo(() => {
        const weekEntries = entries.filter(e => weekDates.includes(e.date));
        if (weekEntries.length === 0) return 'DRAFT';
        if (weekEntries.some(e => e.status === 'REJECTED')) return 'REJECTED';
        if (weekEntries.every(e => e.status === 'LOCKED')) return 'LOCKED';
        if (weekEntries.some(e => e.status === 'SUBMITTED')) return 'SUBMITTED';
        if (weekEntries.every(e => e.status === 'APPROVED' || e.status === 'LOCKED')) return 'APPROVED';
        return 'DRAFT';
    }, [entries, weekDates]);

    const isLocked = derivedStatus === 'SUBMITTED' || derivedStatus === 'APPROVED' || derivedStatus === 'LOCKED';

    const validationErrors: string[] = [];
    const canSubmit = derivedStatus === 'DRAFT' && totalWeekHours > 0;

    const handleSubmit = () => {
        setIsSubmitModalOpen(true);
    };

    const confirmSubmit = async () => {
        setIsSubmitModalOpen(false);
        if (user) {
            const draftEntries = entries.filter(e => weekDates.includes(e.date) && e.status === 'DRAFT');
            await Promise.allSettled(
                draftEntries.map(entry => apiClient.put<TimeEntry>(`/entries/${entry.id}`, { status: 'SUBMITTED' }))
            );
            const refreshed = await apiClient.get<TimeEntry[]>(`/entries?userId=${user.id}`).catch(() => entries);
            setEntries(refreshed);
        }
    };

    const handlePrevWeek = () => {
        setSelectedDate(prev => format(addDays(parseISO(prev), -7), 'yyyy-MM-dd'));
    };

    const handleNextWeek = () => {
        setSelectedDate(prev => format(addDays(parseISO(prev), 7), 'yyyy-MM-dd'));
    };

    const handleAddEntry = () => {
        setIsAddEntryModalOpen(true);
    };

    const refreshData = () => {
        if (user) {
            apiClient.get<TimeEntry[]>(`/entries?userId=${user.id}`).then(setEntries).catch(() => {});
        }
    };

    useRefreshOnFocus(refreshData);

    // Safe date formatting
    const currentDayStat = weekStats.find(d => d.date === selectedDate);
    const dayName = currentDayStat?.dayName || format(parseISO(selectedDate), 'EEE');
    const dayNumber = selectedDate.split('-')[2];

    const weekRangeLabel = `${format(weekStart, 'MMM d')} – ${format(addDays(weekStart, 6), 'MMM d, yyyy')}`;

    return (
        <div className="max-w-7xl mx-auto p-8 animate-in fade-in duration-500 pb-24">
            <TimesheetHeader
                weekRange={weekRangeLabel}
                canSubmit={canSubmit}
                onSubmit={handleSubmit}
                onAddEntry={handleAddEntry}
                onPrevWeek={handlePrevWeek}
                onNextWeek={handleNextWeek}
            />

            {/* Status Banner */}
            <StatusBanner status={derivedStatus} rejectionReason={undefined} />

            <div className="grid grid-cols-1 xl:grid-cols-4 gap-6">

                {/* Left: Main Grid & Table (3 cols) */}
                <div className="xl:col-span-3 space-y-6">
                    {/* Weekly Calendar Grid */}
                    <WeeklyGrid
                        days={weekStats}
                        selectedDate={selectedDate}
                        onSelectDate={setSelectedDate}
                    />

                    {/* Daily Entries */}
                    <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden min-h-[400px]">
                        <div className="px-6 py-4 border-b border-slate-100 flex justify-between items-center bg-slate-50/50">
                            <div>
                                <h3 className="font-semibold text-slate-900 flex items-center">
                                    <span className="text-2xl mr-2 font-bold text-blue-600">{dayNumber}</span>
                                    <span>{dayName}</span>
                                </h3>
                                <p className="text-xs text-slate-500 mt-1">
                                    {currentDayEntries.length} entries • {formatDuration((currentDayStat?.totalHours || 0) * 3600)} total
                                </p>
                            </div>

                            {!isLocked && (
                                <button
                                    onClick={handleAddEntry}
                                    className="px-3 py-2 bg-blue-50 text-blue-600 rounded-lg text-sm font-medium hover:bg-blue-100 transition-colors"
                                >
                                    + Add Entry
                                </button>
                            )}
                        </div>

                        <div className="p-0">
                            {currentDayEntries.length > 0 ? (
                                <DailyEntriesTable
                                    entries={currentDayEntries}
                                    isLocked={isLocked}
                                    dateDisplay={new Date(selectedDate).toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' })}
                                    totalHours={entries.filter(e => e.date === selectedDate).reduce((acc, curr) => acc + durationToSeconds(curr) / 3600, 0)}
                                    // Todo: Implement these handlers
                                    onEdit={(id) => console.log('Edit', id)}
                                    onDelete={(id) => {
                                        apiClient.delete(`/entries/${id}`).then(() => refreshData()).catch(() => {});
                                    }}
                                    onView={(id) => console.log('View', id)}
                                    onAdd={handleAddEntry}
                                />
                            ) : (
                                <div className="flex flex-col items-center justify-center py-20 text-slate-400">
                                    <p>No entries for {selectedDate}</p>
                                    {!isLocked && <p className="text-sm mt-2">Click "+ Add Entry" to log time.</p>}
                                </div>
                            )}
                        </div>
                    </div>
                </div>

                {/* Right: Sidebar Widgets (1 col) */}
                <div className="space-y-6">
                    <WeeklySummaryCard
                        totalHours={totalWeekHours}
                        billableHours={billableWeekHours}
                        expectedHours={40}
                        daysWorked={weekStats.filter(d => d.totalHours > 0).length}
                    />

                    <ValidationChecklist
                        errors={validationErrors}
                        warnings={[]}
                    />

                    {!isLocked && (
                        <div className="pt-4">
                            <button
                                onClick={handleSubmit}
                                disabled={!canSubmit}
                                className="w-full py-3 bg-blue-600 text-white rounded-xl font-medium hover:bg-blue-700 disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed shadow-lg shadow-blue-200 transition-all flex items-center justify-center group"
                            >
                                <span>Submit Timesheet</span>
                                <span className="ml-2 group-hover:translate-x-1 transition-transform">→</span>
                            </button>
                            <p className="text-center text-xs text-slate-400 mt-3">
                                By submitting, you certify that these hours are accurate.
                            </p>
                        </div>
                    )}
                </div>
            </div>

            <SubmitModal
                isOpen={isSubmitModalOpen}
                onClose={() => setIsSubmitModalOpen(false)}
                onConfirm={confirmSubmit}
                weekRange={weekRangeLabel}
                totalHours={totalWeekHours}
                validationErrors={validationErrors}
            />

            <AddEntryModal
                isOpen={isAddEntryModalOpen}
                onClose={() => setIsAddEntryModalOpen(false)}
                onSave={refreshData}
                selectedDate={selectedDate}
            />
        </div>
    );
};

export default TimesheetPage;
