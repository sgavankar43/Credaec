import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { format } from 'date-fns';
import { useAuth } from '../../hooks/useAuth';
import { useTimer } from '../../hooks/useTimer';
import { useToast } from '../../hooks/useToast';
import { useRefreshOnFocus } from '../../hooks/useRefreshOnFocus';
import { pmsService } from '../../services/pmsService';
import type {
    EmployeeProjectSummary,
    EmployeeProjectWorkspace,
    TaskCategory,
    TimeLog,
    WorkCategory,
    WorkType,
} from '../../types/schema';
import TimerHeader from '../../components/employee/timer/TimerHeader';
import LiveTimerCard from '../../components/employee/timer/LiveTimerCard';
import TimerForm from '../../components/employee/timer/TimerForm';
import QuickStartCard from '../../components/employee/timer/QuickStartCard';
import TodaySummaryCard from '../../components/employee/timer/TodaySummaryCard';
import RecentHistoryCard from '../../components/employee/timer/RecentHistoryCard';
import StopTimerModal from '../../components/employee/timer/StopTimerModal';
import EmployeeManualEntryForm from '../../components/employee/timer/EmployeeManualEntryForm';

const WORK_STREAM_LABELS: Record<WorkType, string> = {
    BASELINE: 'Baseline',
    CHANGE_REQUEST: 'Change request',
    OTHER: 'Other',
};

const TimerPage: React.FC = () => {
    const location = useLocation();
    const { user } = useAuth();
    const { success, error } = useToast();
    const timer = useTimer();

    const [projects, setProjects] = useState<EmployeeProjectSummary[]>([]);
    const [categories, setCategories] = useState<TaskCategory[]>([]);
    const [workspace, setWorkspace] = useState<EmployeeProjectWorkspace | null>(null);
    const [todayLogs, setTodayLogs] = useState<TimeLog[]>([]);
    const [workCategory, setWorkCategory] = useState<WorkCategory | ''>('');
    const [selectedTaskCategoryId, setSelectedTaskCategoryId] = useState('');
    const [selectedProject, setSelectedProject] = useState(timer.projectId || '');
    const [workType, setWorkType] = useState<WorkType>(timer.workType || 'OTHER');
    const [selectedCrId, setSelectedCrId] = useState<string>(timer.changeRequestId || '');
    const [notes, setNotes] = useState('');
    const [showStopModal, setShowStopModal] = useState(false);
    const [entryMode, setEntryMode] = useState<'LIVE' | 'MANUAL'>('LIVE');

    const fetchCategories = useCallback(async () => {
        if (!user) return;
        const catList = await pmsService.listTaskCategories().catch(() => []);
        setCategories(Array.isArray(catList) ? catList : []);
    }, [user]);

    useEffect(() => {
        if (timer.isActive || !selectedTaskCategoryId || selectedTaskCategoryId === 'OTHER') return;
        const match = categories.find((c) => c.id === selectedTaskCategoryId);
        if (!match) {
            setSelectedTaskCategoryId('');
            setWorkCategory('');
        } else if (match.workCategory !== workCategory) {
            setWorkCategory(match.workCategory);
        }
    }, [categories, selectedTaskCategoryId, workCategory, timer.isActive]);

    useEffect(() => {
        if (!user) return;
        let cancelled = false;
        pmsService.listEmployeeProjects().catch(() => []).then((list) => {
            if (cancelled) return;
            const rows = Array.isArray(list) ? list : [];
            setProjects(rows);
            const navState = location.state as { projectId?: string } | null;
            if (navState?.projectId) {
                setSelectedProject((prev) => prev || navState.projectId || '');
            }
        });
        void fetchCategories();
        return () => {
            cancelled = true;
        };
    }, [user, location.state, fetchCategories]);

    useRefreshOnFocus(fetchCategories);

    useEffect(() => {
        if (!selectedProject || selectedProject === 'OTHER') {
            setWorkspace(null);
            if (selectedProject === 'OTHER') {
                setWorkType('OTHER');
                setSelectedCrId('');
            }
            return;
        }
        let cancelled = false;
        pmsService
            .getEmployeeProjectWorkspace(selectedProject)
            .then((ws) => {
                if (cancelled) return;
                setWorkspace(ws);
                if (!ws.coreAssignment && ws.crAssignments.length > 0) {
                    setWorkType('CHANGE_REQUEST');
                    setSelectedCrId(ws.crAssignments[0].changeRequestId);
                } else if (ws.coreAssignment) {
                    setWorkType((prev) =>
                        prev === 'CHANGE_REQUEST' && ws.crAssignments.length === 0 ? 'BASELINE' : prev
                    );
                    if (ws.crAssignments.length > 0) {
                        setSelectedCrId((prev) => prev || ws.crAssignments[0].changeRequestId);
                    } else {
                        setSelectedCrId('');
                    }
                } else {
                    setWorkType('OTHER');
                    setSelectedCrId('');
                }
            })
            .catch(() => {
                if (!cancelled) setWorkspace(null);
            });
        return () => {
            cancelled = true;
        };
    }, [selectedProject]);

    const fetchTodayLogs = useCallback(() => {
        if (!user) return;
        const today = format(new Date(), 'yyyy-MM-dd');
        pmsService
            .listTimeLogs({ employeeId: user.id, startDate: today, endDate: today })
            .then((rows) => setTodayLogs(Array.isArray(rows) ? rows : []))
            .catch(() => setTodayLogs([]));
    }, [user]);

    useEffect(() => {
        fetchTodayLogs();
    }, [fetchTodayLogs]);

    useEffect(() => {
        if (timer.isActive) {
            setWorkCategory(timer.workCategory || 'BILLABLE');
            setSelectedTaskCategoryId(timer.taskCategoryId || 'OTHER');
            setSelectedProject(timer.projectId || 'OTHER');
            setWorkType(timer.workType || 'OTHER');
            setSelectedCrId(timer.changeRequestId || '');
        }
    }, [timer.isActive, timer.projectId, timer.workType, timer.workCategory, timer.taskCategoryId, timer.changeRequestId]);

    const handleStart = async (
        overrideProjectId?: string | null,
        overrideWorkType?: WorkType,
        overrideCrId?: string | null,
        overrideCategory?: WorkCategory,
        overrideTaskCategoryId?: string | null,
    ) => {
        const taskCatId = overrideTaskCategoryId !== undefined
            ? (overrideTaskCategoryId || 'OTHER')
            : selectedTaskCategoryId;
        if (!taskCatId) {
            error('Select a task category.');
            return;
        }
        const catMeta = categories.find((c) => c.id === taskCatId);
        const category = catMeta ? catMeta.workCategory : (overrideCategory || workCategory);
        if (!category) {
            error('Select a billing category first.');
            return;
        }
        if (catMeta?.isNotesRequired && !notes.trim()) {
            error(`Notes are required for "${catMeta.name}".`);
            return;
        }
        const rawProject = overrideProjectId !== undefined ? (overrideProjectId || 'OTHER') : selectedProject;
        if (!rawProject) {
            error('Select a project or Other.');
            return;
        }
        const wt = rawProject === 'OTHER' ? 'OTHER' : (overrideWorkType || workType);
        const crId = wt === 'CHANGE_REQUEST' ? (overrideCrId ?? selectedCrId) : null;

        if (wt === 'CHANGE_REQUEST' && !crId) {
            error('Select an assigned change request first.');
            return;
        }

        const started = await timer.start({
            projectId: rawProject === 'OTHER' ? null : rawProject,
            workType: wt,
            workCategory: category,
            isBillable: category === 'BILLABLE',
            changeRequestId: crId,
            taskCategoryId: taskCatId === 'OTHER' ? null : taskCatId,
            notes,
        });
        if (!started) {
            error('Unable to start timer for this selection.');
            return;
        }
        if (started.finalizedEntry) {
            fetchTodayLogs();
        }
    };

    const handleConfirmStop = async () => {
        setShowStopModal(false);
        const saved = await timer.stop(notes);
        setNotes('');
        if (saved) {
            success(`Saved ${saved.hoursLogged.toFixed(2)}h live session (auto-approved & open for review).`);
        }
        fetchTodayLogs();
    };

    const summary = useMemo(() => {
        let baseSec = 0;
        let crSec = 0;
        todayLogs.forEach((l) => {
            const sec = Math.round(Number(l.hoursLogged || 0) * 3600);
            if (l.workType === 'CHANGE_REQUEST') crSec += sec;
            else baseSec += sec;
        });
        if (timer.isActive) {
            if (timer.workType === 'CHANGE_REQUEST') crSec += timer.elapsedSeconds;
            else baseSec += timer.elapsedSeconds;
        }
        return {
            dailyTotalSeconds: baseSec + crSec,
            baselineSeconds: baseSec,
            changeRequestSeconds: crSec,
        };
    }, [todayLogs, timer.isActive, timer.workType, timer.elapsedSeconds]);

    const recentHistory = useMemo(
        () =>
            todayLogs.slice(0, 6).map((l) => ({
                id: l.id,
                projectTitle: l.projectId
                    ? `${l.projectCode ? `${l.projectCode}: ` : ''}${l.projectTitle || l.projectId}`
                    : 'Other',
                workType: l.workType,
                taskCategoryName: l.taskCategoryName || null,
                changeTitle: l.changeRequestTitle ?? l.changeTitle,
                durationSeconds: Math.round(Number(l.hoursLogged || 0) * 3600),
                source: l.source,
                status: l.status,
            })),
        [todayLogs],
    );

    const quickStartItems = useMemo(() => {
        const seen = new Set<string>();
        const list: Array<{
            id: string;
            projectId: string | null;
            projectTitle: string;
            workType: WorkType;
            workCategory: WorkCategory;
            taskCategoryId: string | null;
            changeRequestId: string | null;
            label: string;
        }> = [];
        for (const l of todayLogs) {
            const key = `${l.projectId || 'OTHER'}:${l.workType}:${l.workCategory}:${l.taskCategoryId || 'OTHER'}:${l.changeRequestId || ''}`;
            if (seen.has(key)) continue;
            seen.add(key);
            list.push({
                id: key,
                projectId: l.projectId,
                projectTitle: l.projectId
                    ? `${l.projectCode ? `${l.projectCode}: ` : ''}${l.projectTitle || l.projectId}`
                    : 'Other',
                workType: l.workType,
                workCategory: l.workCategory || (l.isBillable ? 'BILLABLE' : 'NON_BILLABLE'),
                taskCategoryId: l.taskCategoryId || null,
                changeRequestId: l.changeRequestId,
                label:
                    l.taskCategoryName
                        ? l.taskCategoryName
                        : l.workType === 'CHANGE_REQUEST'
                          ? l.changeRequestTitle || l.changeTitle || 'Change request'
                          : WORK_STREAM_LABELS[l.workType],
            });
            if (list.length >= 4) break;
        }
        return list;
    }, [todayLogs]);

    const activeProjectId = timer.isActive ? timer.projectId : selectedProject;
    const activeProjectSummary =
        activeProjectId && activeProjectId !== 'OTHER'
            ? projects.find((p) => p.id === activeProjectId)
            : null;
    const displayProject =
        activeProjectId === 'OTHER'
            ? 'Other'
            : activeProjectSummary
              ? `${activeProjectSummary.projectCode}: ${activeProjectSummary.title}`
              : timer.projectName || 'Select project';
    const displayTask = timer.isActive
        ? `${timer.taskCategoryName ? `${timer.taskCategoryName} · ` : ''}${WORK_STREAM_LABELS[timer.workType]}${timer.changeTitle ? `: ${timer.changeTitle}` : ''}`
        : `${categories.find((c) => c.id === selectedTaskCategoryId)?.name ? `${categories.find((c) => c.id === selectedTaskCategoryId)?.name} · ` : ''}${
              workType === 'CHANGE_REQUEST'
                  ? `Change request: ${workspace?.crAssignments.find((c) => c.changeRequestId === selectedCrId)?.title || ''}`
                  : WORK_STREAM_LABELS[workType]
          }`;

    return (
        <div className="erp-page">
            <TimerHeader activeMode={entryMode} onModeChange={setEntryMode} />

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <div className="lg:col-span-2 space-y-6">
                    {entryMode === 'LIVE' ? (
                        <>
                            <LiveTimerCard
                                isRunning={timer.isRunning}
                                isPaused={timer.isPaused}
                                elapsedSeconds={timer.elapsedSeconds}
                                project={displayProject}
                                task={displayTask}
                                isBillable={timer.isActive ? timer.isBillable : workCategory === 'BILLABLE'}
                                onStart={() => handleStart()}
                                onPause={() => timer.pause()}
                                onStop={() => setShowStopModal(true)}
                                disabled={!timer.isActive && (!selectedTaskCategoryId || !workCategory || !selectedProject)}
                            />

                            <TimerForm
                                projects={projects}
                                workspace={workspace}
                                categories={categories}
                                workCategory={workCategory}
                                selectedTaskCategoryId={selectedTaskCategoryId}
                                selectedProject={selectedProject}
                                workType={workType}
                                selectedChangeRequestId={selectedCrId}
                                notes={notes}
                                onWorkCategoryChange={setWorkCategory}
                                onTaskCategoryChange={(nextId) => {
                                    setSelectedTaskCategoryId(nextId);
                                    const nextCat = categories.find((c) => c.id === nextId);
                                    if (nextCat) {
                                        setWorkCategory(nextCat.workCategory);
                                    } else if (!nextId) {
                                        setWorkCategory('');
                                    }
                                }}
                                onProjectChange={(val) => {
                                    setSelectedProject(val);
                                    setSelectedCrId('');
                                    if (val === 'OTHER') {
                                        setWorkType('OTHER');
                                    }
                                }}
                                onWorkTypeChange={setWorkType}
                                onChangeRequestChange={setSelectedCrId}
                                onNotesChange={setNotes}
                                onStart={timer.isActive ? undefined : () => handleStart()}
                                readOnly={timer.isActive}
                            />
                        </>
                    ) : (
                        <EmployeeManualEntryForm
                            projects={projects}
                            categories={categories}
                            defaultProjectId={selectedProject}
                            onSuccess={fetchTodayLogs}
                            onSwitchToLive={() => setEntryMode('LIVE')}
                            isTimerRunning={timer.isActive}
                        />
                    )}
                </div>

                <div>
                    <TodaySummaryCard
                        dailyTotalSeconds={summary.dailyTotalSeconds}
                        baselineSeconds={summary.baselineSeconds}
                        changeRequestSeconds={summary.changeRequestSeconds}
                        sessionCount={todayLogs.length}
                    />

                    <RecentHistoryCard entries={recentHistory} />

                    <QuickStartCard
                        recents={quickStartItems}
                        onQuickStart={(pid, wt, crId, cat, taskCatId) => handleStart(pid, wt, crId, cat, taskCatId)}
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
