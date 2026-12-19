import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { useTimer } from '../../hooks/useTimer';
import { useToast } from '../../hooks/useToast';
import { pmsService } from '../../services/pmsService';
import type { EmployeeProjectSummary, EmployeeProjectWorkspace, TimeLog, WorkType } from '../../types/schema';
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
    const { success, error } = useToast();
    const timer = useTimer();

    const [projects, setProjects] = useState<EmployeeProjectSummary[]>([]);
    const [workspace, setWorkspace] = useState<EmployeeProjectWorkspace | null>(null);
    const [todayLogs, setTodayLogs] = useState<TimeLog[]>([]);
    const [selectedProject, setSelectedProject] = useState(timer.projectId || '');
    const [workType, setWorkType] = useState<WorkType>(timer.workType || 'BASELINE');
    const [selectedCrId, setSelectedCrId] = useState<string>(timer.changeRequestId || '');
    const [notes, setNotes] = useState('');
    const [showStopModal, setShowStopModal] = useState(false);

    useEffect(() => {
        if (!user) return;
        let cancelled = false;
        pmsService
            .listEmployeeProjects()
            .then(list => {
                if (cancelled) return;
                const rows = Array.isArray(list) ? list : [];
                setProjects(rows);
                const navState = location.state as { projectId?: string } | null;
                setSelectedProject(prev => prev || timer.projectId || navState?.projectId || rows[0]?.id || '');
            })
            .catch(() => {
                if (!cancelled) setProjects([]);
            });
        return () => {
            cancelled = true;
        };
    }, [user, timer.projectId, location.state]);

    useEffect(() => {
        if (!selectedProject) {
            setWorkspace(null);
            return;
        }
        let cancelled = false;
        pmsService
            .getEmployeeProjectWorkspace(selectedProject)
            .then(ws => {
                if (cancelled) return;
                setWorkspace(ws);
                if (!ws.coreAssignment && ws.crAssignments.length > 0) {
                    setWorkType('CHANGE_REQUEST');
                    setSelectedCrId(ws.crAssignments[0].changeRequestId);
                } else {
                    setWorkType(prev => (prev === 'CHANGE_REQUEST' && ws.crAssignments.length === 0 ? 'BASELINE' : prev));
                    if (ws.crAssignments.length > 0) {
                        setSelectedCrId(prev => prev || ws.crAssignments[0].changeRequestId);
                    } else {
                        setSelectedCrId('');
                    }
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
        const today = new Date().toISOString().slice(0, 10);
        pmsService
            .listTimeLogs({ employeeId: user.id, startDate: today, endDate: today })
            .then(rows => setTodayLogs(Array.isArray(rows) ? rows : []))
            .catch(() => setTodayLogs([]));
    }, [user]);

    useEffect(() => {
        fetchTodayLogs();
    }, [fetchTodayLogs]);

    useEffect(() => {
        if (timer.isActive) {
            setSelectedProject(timer.projectId);
            setWorkType(timer.workType);
            setSelectedCrId(timer.changeRequestId || '');
        }
    }, [timer.isActive, timer.projectId, timer.workType, timer.changeRequestId]);

    const handleStart = async (
        overrideProjectId?: string,
        overrideWorkType?: WorkType,
        overrideCrId?: string | null,
    ) => {
        const projectId = overrideProjectId || selectedProject;
        const wt = overrideWorkType || workType;
        const crId = wt === 'CHANGE_REQUEST' ? (overrideCrId ?? selectedCrId) : null;

        if (!projectId) {
            error('Select an assigned project first.');
            return;
        }
        if (wt === 'CHANGE_REQUEST' && !crId) {
            error('Select an assigned Change Request first.');
            return;
        }

        const started = await timer.start({
            projectId,
            workType: wt,
            changeRequestId: crId,
            notes,
        });
        if (!started) {
            error('Unable to start timer for this assignment.');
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
            success(`Saved ${saved.hoursLogged.toFixed(2)}h (${saved.workType}).`);
        }
        fetchTodayLogs();
    };

    const summary = useMemo(() => {
        let baseSec = 0;
        let crSec = 0;
        todayLogs.forEach(l => {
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
            todayLogs.slice(0, 6).map(l => ({
                id: l.id,
                projectTitle: `${l.projectCode ? `${l.projectCode}: ` : ''}${l.projectTitle || l.projectId}`,
                workType: l.workType,
                changeTitle: l.changeRequestTitle ?? l.changeTitle,
                durationSeconds: Math.round(Number(l.hoursLogged || 0) * 3600),
            })),
        [todayLogs],
    );

    const quickStartItems = useMemo(() => {
        const seen = new Set<string>();
        const list: Array<{
            id: string;
            projectId: string;
            projectTitle: string;
            workType: WorkType;
            changeRequestId: string | null;
            label: string;
        }> = [];
        for (const l of todayLogs) {
            const key = `${l.projectId}:${l.workType}:${l.changeRequestId || ''}`;
            if (seen.has(key)) continue;
            seen.add(key);
            list.push({
                id: key,
                projectId: l.projectId,
                projectTitle: `${l.projectCode ? `${l.projectCode}: ` : ''}${l.projectTitle || l.projectId}`,
                workType: l.workType,
                changeRequestId: l.changeRequestId,
                label: l.workType === 'CHANGE_REQUEST'
                    ? (l.changeRequestTitle || l.changeTitle || 'Change Request')
                    : 'Baseline Scope',
            });
            if (list.length >= 4) break;
        }
        return list;
    }, [todayLogs]);

    const activeProjectSummary = projects.find(p => p.id === (timer.isActive ? timer.projectId : selectedProject));
    const displayTask =
        timer.isActive
            ? `${timer.workType}${timer.changeTitle ? `: ${timer.changeTitle}` : ''}`
            : workType === 'CHANGE_REQUEST'
              ? `CHANGE_REQUEST: ${workspace?.crAssignments.find(c => c.changeRequestId === selectedCrId)?.title || ''}`
              : 'BASELINE Scope';

    return (
        <div className="erp-page">
            <TimerHeader />

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <div className="lg:col-span-2">
                    <LiveTimerCard
                        isRunning={timer.isRunning}
                        isPaused={timer.isPaused}
                        elapsedSeconds={timer.elapsedSeconds}
                        project={
                            activeProjectSummary
                                ? `${activeProjectSummary.projectCode}: ${activeProjectSummary.title}`
                                : timer.projectName
                        }
                        task={displayTask}
                        onStart={() => handleStart()}
                        onPause={() => timer.pause()}
                        onStop={() => setShowStopModal(true)}
                        disabled={!selectedProject && !timer.isActive}
                    />

                    <TimerForm
                        projects={projects}
                        workspace={workspace}
                        selectedProject={selectedProject}
                        workType={workType}
                        selectedChangeRequestId={selectedCrId}
                        notes={notes}
                        onProjectChange={val => {
                            setSelectedProject(val);
                            setSelectedCrId('');
                        }}
                        onWorkTypeChange={setWorkType}
                        onChangeRequestChange={setSelectedCrId}
                        onNotesChange={setNotes}
                        onStart={timer.isActive ? undefined : () => handleStart()}
                        readOnly={timer.isActive}
                    />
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
                        onQuickStart={(pid, wt, crId) => handleStart(pid, wt, crId)}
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
