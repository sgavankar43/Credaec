
import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useLocation } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { mockBackend } from '../../services/mockBackend';
import { useToast } from '../../hooks/useToast';
import type { Project, TaskCategory, TimeEntry } from '../../types/schema';
import TimerHeader from '../../components/employee/timer/TimerHeader';
import LiveTimerCard from '../../components/employee/timer/LiveTimerCard';
import TimerForm from '../../components/employee/timer/TimerForm';
import ProofUploadCard from '../../components/employee/timer/ProofUploadCard';
import QuickStartCard from '../../components/employee/timer/QuickStartCard';
import TodaySummaryCard from '../../components/employee/timer/TodaySummaryCard';
import RecentHistoryCard from '../../components/employee/timer/RecentHistoryCard';
import StopTimerModal from '../../components/employee/timer/StopTimerModal';
import ProofPendingCard from '../../components/employee/timer/ProofPendingCard';

interface ActiveTimer extends TimeEntry {
    status: 'RUNNING' | 'PAUSED';
    accumulatedSeconds: number;
    projectName?: string;
    userName?: string;
}

const TimerPage: React.FC = () => {
    const location = useLocation();
    const { user } = useAuth();
    const { error } = useToast();

    // 1. Timer State (Linked to Backend)
    const [isRunning, setIsRunning] = useState(false);
    const [isPaused, setIsPaused] = useState(false);
    const [elapsedSeconds, setElapsedSeconds] = useState(0);
    const timerRef = useRef<number | null>(null);

    // 2. Form State
    const [projects, setProjects] = useState<Project[]>([]);
    const [categories, setCategories] = useState<TaskCategory[]>([]);
    const [selectedProject, setSelectedProject] = useState('');
    const [selectedCategory, setSelectedCategory] = useState('');
    const [notes, setNotes] = useState('');
    const [hasProofFile, setHasProofFile] = useState(false);

    // Load Projects and Check for Active Timer on Mount
    useEffect(() => {
        // Load Projects and Categories
        setProjects(mockBackend.getProjects());
        setCategories(mockBackend.getTaskCategories());

        // Check for active timer for this user
        if (user) {
            const activeTimer = mockBackend.getActiveTimer(user.id) as ActiveTimer | null;
            if (activeTimer) {
                const status = activeTimer.status;
                const totalSeconds = activeTimer.accumulatedSeconds || (activeTimer.durationMinutes * 60);

                if (status === 'PAUSED') {
                    setIsRunning(false);
                    setIsPaused(true);
                    setElapsedSeconds(totalSeconds); // Restore correctly
                } else {
                    setIsRunning(true);
                    setIsPaused(false);
                    // If running, calculate live drift from start time
                    const start = new Date(activeTimer.startTime!).getTime();
                    const now = Date.now();
                    const currentRunSeconds = Math.floor((now - start) / 1000);
                    setElapsedSeconds(totalSeconds + currentRunSeconds);
                }

                setSelectedProject(activeTimer.projectId);
                setSelectedCategory(activeTimer.categoryId);
                setNotes(activeTimer.description || '');
            }
        }
    }, [user]);

    // Calculate daily stats - Moved to top level
    const dailyEntries = useMemo(() => {
        if (!user) return [];
        const todayStr = new Date().toISOString().split('T')[0];
        const allEntries = mockBackend.getEntries(user.id);
        return allEntries.filter(e => e.date === todayStr);
    }, [user]);


    // Initialize from location state
    useEffect(() => {
        if (!isRunning && !isPaused && location.state && location.state.projectId) {
            setSelectedProject(location.state.projectId);
        }
    }, [location.state, isRunning, isPaused]);

    // 3. UI State
    const [showStopModal, setShowStopModal] = useState(false);

    // 4. Timer Interval Logic
    useEffect(() => {
        if (isRunning) {
            timerRef.current = window.setInterval(() => {
                setElapsedSeconds(prev => prev + 1);
            }, 1000);
        } else if (timerRef.current) {
            clearInterval(timerRef.current);
        }
        return () => {
            if (timerRef.current) clearInterval(timerRef.current);
        };
    }, [isRunning]);

    // 5. Actions
    const handleStart = (projectId?: string, categoryId?: string) => {
        if (!user) return;

        const project = projectId || selectedProject;
        const category = categoryId || selectedCategory;

        if (!project || !category) {
            error('Please select a project and category first.');
            return;
        }

        if (projectId) setSelectedProject(projectId);
        if (categoryId) setSelectedCategory(categoryId);

        if (isPaused && !projectId && !categoryId) {
            // RESUME
            mockBackend.resumeTimer(user.id);
            setIsPaused(false);
            setIsRunning(true);
            // Do NOT reset elapsedSeconds here!
        } else {
            // NEW START
            mockBackend.startTimer(user.id, user.name, project, category);
            setIsRunning(true);
            setIsPaused(false);
            setElapsedSeconds(0);
        }
    };

    const handlePause = () => {
        if (!user) return;
        mockBackend.pauseTimer(user.id);
        setIsRunning(false);
        setIsPaused(true);
    };

    const handleStopRequest = () => {
        // Just UI update to show modal
        setShowStopModal(true);
    };

    const handleConfirmStop = () => {
        if (!user) return;

        // Backend Call
        mockBackend.stopTimer(user.id, notes);

        setIsRunning(false);
        setIsPaused(false); // Reset pause state
        setElapsedSeconds(0);
        setNotes('');
        setHasProofFile(false);
        setShowStopModal(false);
    };

    // ID to Name helpers
    const getProjectName = (id: string) => projects.find(p => p.id === id)?.name || id;
    const getCategoryName = (id: string) => categories.find(c => c.id === id)?.name || id;

    // Helper to check if category needs proof
    const isProofRequired = categories.find(c => c.id === selectedCategory)?.isProofRequired || false;

    return (
        <div className="max-w-[1600px] mx-auto pb-12">

            {/* Header */}
            <TimerHeader />

            <div className="grid grid-cols-1 xl:grid-cols-12 gap-8">

                {/* Left Column (Main Control) - 7 Cols */}
                <div className="xl:col-span-7 space-y-6">

                    {/* Live Timer OR Resume View */}
                    {(isRunning || isPaused) ? (
                        <LiveTimerCard
                            isRunning={isRunning}
                            isPaused={isPaused} // Assume we add this prop or just use styling
                            elapsedSeconds={elapsedSeconds}
                            project={selectedProject ? getProjectName(selectedProject) : undefined}
                            task={selectedCategory ? getCategoryName(selectedCategory) : undefined}
                            onStart={handleStart}
                            onPause={handlePause}
                            onStop={handleStopRequest}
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

                    {/* Proof Upload (Conditional) */}
                    <ProofUploadCard
                        isRequired={isProofRequired}
                        hasFile={hasProofFile}
                        onUpload={() => setHasProofFile(true)}
                        onRemove={() => setHasProofFile(false)}
                    />

                    {/* Quick Start Chips */}
                    {!isRunning && (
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

                {/* Right Column (Summary & History) - 5 Cols */}
                <div className="xl:col-span-5 space-y-6">
                    <TodaySummaryCard
                        dailyTotal={dailyEntries.reduce((acc, curr) => acc + curr.durationMinutes, 0)}
                        billable={dailyEntries.filter(e => e.isBillable).reduce((acc, curr) => acc + curr.durationMinutes, 0)}
                        nonBillable={dailyEntries.filter(e => !e.isBillable).reduce((acc, curr) => acc + curr.durationMinutes, 0)}
                    />
                    <ProofPendingCard count={dailyEntries.filter(e => e.isBillable && !e.proofUrl).length} />
                    <RecentHistoryCard
                        entries={dailyEntries.slice(0, 5).map(e => {
                            const proj = projects.find(p => p.id === e.projectId);
                            return {
                                id: e.id,
                                projectName: proj?.name || 'Unknown Project',
                                category: getCategoryName(e.categoryId),
                                durationMinutes: e.durationMinutes,
                                status: e.status,
                                proof: !!e.proofUrl
                            };
                        })}
                    />
                </div>

            </div>

            {/* Modals */}
            <StopTimerModal
                isOpen={showStopModal}
                onClose={() => setShowStopModal(false)}
                onConfirm={handleConfirmStop}
                isProofMissing={isProofRequired && !hasProofFile}
            />

        </div>
    );
};

export default TimerPage;
