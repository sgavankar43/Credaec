import { BrowserRouter as Router, Navigate, Route, Routes } from 'react-router-dom';
import DashboardLayout from './layouts/DashboardLayout';
import EmployeeLayout from './layouts/EmployeeLayout';

import LoginPage from './pages/Auth/Login';
import ForgotPasswordPage from './pages/Auth/ForgotPassword';
import ResetPasswordPage from './pages/Auth/ResetPassword';

import AdminDashboard from './pages/Admin/Dashboard';
import { ClientList } from './pages/Clients/ClientList';
import { ClientDetail } from './pages/Clients/ClientDetail';
import { ProjectList } from './pages/Projects/ProjectList';
import { CreateProject } from './pages/Projects/CreateProject';
import { ProjectDetail } from './pages/Projects/ProjectDetail';
import TeamPage from './pages/Admin/TeamPage';
import TimesheetsPage from './pages/Admin/TimesheetsPage';
import ApprovalsPage from './pages/Admin/ApprovalsPage';
import TaskCategoriesPage from './pages/Admin/TaskCategoriesPage';
import { SixMonthAuditPage } from './pages/Admin/SixMonthAuditPage';
import CalendarPage from './pages/Calendar/CalendarPage';
import SettingsPage from './pages/Admin/Settings/SettingsPage';

import EmployeeDashboard from './pages/Employee/Dashboard';
import TimerPage from './pages/Employee/TimerPage';
import MyProjectsPage from './pages/Employee/MyProjects';
import EmployeeProjectDetail from './pages/Employee/ProjectDetail';

import { AuthProvider } from './context/AuthProvider';
import { LanguageProvider } from './context/LanguageProvider';
import { ToastProvider } from './context/ToastProvider';
import { ToastContainer } from './components/ui/Toast';
import ProtectedRoute from './components/auth/ProtectedRoute';

function App() {
    return (
        <ToastProvider>
            <LanguageProvider>
                <AuthProvider>
                    <Router future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
                        <Routes>
                            <Route path="/login" element={<LoginPage />} />
                            <Route path="/forgot-password" element={<ForgotPasswordPage />} />
                            <Route path="/reset-password" element={<ResetPasswordPage />} />
                            <Route path="/" element={<Navigate to="/login" replace />} />

                            <Route
                                path="/admin"
                                element={
                                    <ProtectedRoute requiredRole="ADMIN">
                                        <DashboardLayout />
                                    </ProtectedRoute>
                                }
                            >
                                <Route index element={<Navigate to="dashboard" replace />} />
                                <Route path="dashboard" element={<AdminDashboard />} />
                                <Route path="clients" element={<ClientList />} />
                                <Route path="clients/:id" element={<ClientDetail />} />
                                <Route path="projects" element={<ProjectList />} />
                                <Route path="projects/new" element={<CreateProject />} />
                                <Route path="projects/:id" element={<ProjectDetail />} />
                                <Route path="projects/:id/edit" element={<CreateProject />} />
                                <Route path="timesheets" element={<TimesheetsPage />} />
                                <Route path="approvals" element={<ApprovalsPage />} />
                                <Route path="categories" element={<TaskCategoriesPage />} />
                                <Route path="team" element={<TeamPage />} />
                                <Route path="audits" element={<SixMonthAuditPage />} />
                                <Route path="calendar" element={<CalendarPage />} />
                                <Route path="settings" element={<SettingsPage />} />
                            </Route>

                            <Route
                                path="/employee"
                                element={
                                    <ProtectedRoute requiredRole="EMPLOYEE">
                                        <EmployeeLayout />
                                    </ProtectedRoute>
                                }
                            >
                                <Route index element={<Navigate to="dashboard" replace />} />
                                <Route path="dashboard" element={<EmployeeDashboard />} />
                                <Route path="projects" element={<MyProjectsPage />} />
                                <Route path="projects/:id" element={<EmployeeProjectDetail />} />
                                <Route path="timer" element={<TimerPage />} />
                                <Route path="calendar" element={<CalendarPage />} />
                            </Route>

                            <Route path="*" element={<Navigate to="/login" replace />} />
                        </Routes>
                        <ToastContainer />
                    </Router>
                </AuthProvider>
            </LanguageProvider>
        </ToastProvider>
    );
}

export default App;
