import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useLocation } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { useTimer } from '../../hooks/useTimer';
import { apiClient } from '../../services/apiClient';
import { durationToSeconds } from '../../lib/duration';
import { useToast } from '../../hooks/useToast';
import type { Project, TaskCategory, TimeEntry } from '../../types/schema';
import TimerHeader from '../../components/employee/timer/TimerHeader';
import LiveTimerCard from '../../components/employee/timer/LiveTimerCard';
import TimerForm from '../../components/employee/timer/TimerForm';
import QuickStartCard from '../../components/employee/timer/QuickStartCard';
import TodaySummaryCard from '../../components/employee/timer/TodaySummaryCard';
import RecentHistoryCard from '../../components/employee/timer/RecentHistoryCard';
import StopTimerModal from '../../components/employee/timer/StopTimerModal';

const TimerPage: React.FC = () => {
    const location = useLocation();
    const { user } = useAuth();
    const { error } = useToast();
    const timer = useTimer();

    const [projects, setProjects] = useState<Project[]>([]);
    const [categories, setCategories] = useState<TaskCategory[]>([]);
    const [entries, setEntries] = useState<TimeEntry[]>([]);
    const [selectedProject, setSelectedProject] = useState(timer.projectId || '');
    const [selectedCategory, setSelectedCategory] = useState(timer.categoryId || '');
    const [notes, setNotes] = useState('');

    useEffect(() => {
        apiClient.get<Project[]>('/projects')
            .then(setProjects)
            .catch(() => setProjects([]));

        apiClient.get<TaskCategory[]>('/categories')
            .then(setCategories)
            .catch(() => setCategories([]));
    }, []);

    const fetchEntries = useCallback(() => {
        if (!user) return;
        const today = new Date().toISOString().split('T')[0];
        apiClient.get<TimeEntry[]>(`/entries?userId=${user.id}&date=${today}`)
            .then(setEntries)
            .catch(() => setEntries([]));
    }, [user]);

    useEffect(() => {
        fetchEntries();
    }, [fetchEntries]);

    useEffect(() => {
        if (timer.isActive) {
            setSelectedProject(timer.projectId);
            setSelectedCategory(timer.categoryId);
        }
    }, [timer.isActive, timer.projectId, timer.categoryId]);

    useEffect(() => {
        const navState = location.state as { projectId?: string } | null;
        if (!timer.isActive && !timer.isPaused && navState?.projectId) {
            setSelectedProject(navState.projectId);
        }
    }, [location.state, timer.isActive, timer.isPaused]);

    const dailyEntries = useMemo(() => entries, [entries]);

    const [showStopModal, setShowStopModal] = useState(false);

    const handleStart = async (projectId?: string, categoryId?: string) => {
        const project = projectId || selectedProject;
        const category = categoryId || selectedCategory;

        if (!project || !category) {
            error('Please select a project and category first.');
            return;
        }

        if (projectId) setSelectedProject(projectId);
        if (categoryId) setSelectedCategory(categoryId);

        const updated = await timer.start(project, category);
        // Starting a different project finalizes the previous open timer into an entry.
        if (updated?.finalizedEntry) fetchEntries();
    };

    const handlePause = () => {
        timer.pause();
    };

    const handleConfirmStop = async () => {
        setShowStopModal(false);
        await timer.stop(notes);
        setNotes('');
        fetchEntries();
    };

    const getProjectName = (id: string) => projects.find(p => p.id === id)?.name || id;
    const getCategoryName = (id: string) => categories.find(c => c.id === id)?.name || id;

    return (
        <div className="max-w-[1600px] mx-auto pb-12">
            <TimerHeader />

            <div className="grid grid-cols-1 xl:grid-cols-12 gap-8">
                <div className="xl:col-span-7 space-y-6">
                    {(timer.isRunning || timer.isPaused) ? (
                        <LiveTimerCard
                            isRunning={timer.isRunning}
                            isPaused={timer.isPaused}
                            elapsedSeconds={timer.elapsedSeconds}
                            project={timer.projectId ? getProjectName(timer.projectId) : undefined}
                            task={timer.categoryId ? getCategoryName(timer.categoryId) : undefined}
                            onStart={handleStart}
                            onPause={handlePause}
                            onStop={() => setShowStopModal(true)}
                            disabled={false}
                        />
                    ) : (
                        <TimerForm
                            projects={projects}
                            categories={categories}
                            selectedProject={selectedProject}
                            selectedCategory={selectedCategory}
                            notes={notes}
                            onProjectChange={setSelectedProject}
                            onCategoryChange={setSelectedCategory}
                            onNotesChange={setNotes}
                            onStart={handleStart}
                            readOnly={false}
                        />
                    )}

                    {!timer.isRunning && !timer.isPaused && (
                        <QuickStartCard
                            recents={dailyEntries.slice(0, 3).map(e => {
                                const proj = projects.find(p => p.id === e.projectId);
                                return {
                                    id: e.id,
                                    project: proj ? proj.name : 'Unknown',
                                    category: getCategoryName(e.categoryId),
                                    categoryId: e.categoryId,
                                    projectId: e.projectId
                                };
                            })}
                            onQuickStart={(pid, cat) => {
                                handleStart(pid, cat);
                            }}
                        />
                    )}
                </div>

                <div className="xl:col-span-5 space-y-6">
                    <TodaySummaryCard
                        dailyTotalSeconds={dailyEntries.reduce((acc, curr) => acc + durationToSeconds(curr), 0)}
                        billableSeconds={dailyEntries.filter(e => e.isBillable).reduce((acc, curr) => acc + durationToSeconds(curr), 0)}
                        nonBillableSeconds={dailyEntries.filter(e => !e.isBillable).reduce((acc, curr) => acc + durationToSeconds(curr), 0)}
                    />
                    <RecentHistoryCard
                        entries={dailyEntries.slice(0, 5).map(e => {
                            const proj = projects.find(p => p.id === e.projectId);
                            return {
                                id: e.id,
                                projectName: proj?.name || 'Unknown Project',
                                category: getCategoryName(e.categoryId),
                                durationSeconds: durationToSeconds(e),
                                status: e.status
                            };
                        })}
                    />
                </div>
            </div>

            <StopTimerModal
                isOpen={showStopModal}
                onClose={() => setShowStopModal(false)}
                onConfirm={handleConfirmStop}
            />
        </div>
    );
};

export default TimerPage;
