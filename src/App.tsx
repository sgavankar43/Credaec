import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import DashboardLayout from './layouts/DashboardLayout';
import EmployeeLayout from './layouts/EmployeeLayout';

import LoginPage from './pages/Auth/Login';
import ForgotPasswordPage from './pages/Auth/ForgotPassword';
import ResetPasswordPage from './pages/Auth/ResetPassword';
import TestPage from './Test';

import AdminDashboard from './pages/Admin/Dashboard';

import ClientListPage from './pages/Clients/ClientList';
import ClientDetail from './pages/Clients/ClientDetail';
import TaskListPage from './pages/Tasks/TaskList';
import CreateProjectPage from './pages/Projects/CreateProject';
import ProjectListPage from './pages/Projects/ProjectList';
import ApprovalsPage from './pages/Admin/ApprovalsPage';
import TeamPage from './pages/Admin/TeamPage';
import AdminTimesheetsPage from './pages/Admin/Timesheets';
import AdminReportsPage from './pages/Admin/Reports/AdminReportsPage';
import InvoicesPage from './pages/Admin/Billing/InvoicesPage';
import CreateInvoicePage from './pages/Admin/Billing/CreateInvoicePage';
import InvoiceDetailPage from './pages/Admin/Billing/InvoiceDetailPage';
import PayrollPage from './pages/Admin/Payroll/PayrollPage';
import AvailabilityPage from './pages/Admin/Availability/AvailabilityPage';
import SettingsPage from './pages/Admin/Settings/SettingsPage';

// Employee Pages
import EmployeeDashboard from './pages/Employee/Dashboard';
import TimerPage from './pages/Employee/TimerPage';
import TimesheetPage from './pages/Employee/TimesheetPage';
import MyProjectsPage from './pages/Employee/MyProjects';
import MyReportsPage from './pages/Employee/MyReports';
import { AuthProvider } from './context/AuthProvider';
import { ThemeProvider } from './context/ThemeProvider';
import { LanguageProvider } from './context/LanguageProvider';
import { ToastProvider } from './context/ToastProvider';
import { ToastContainer } from './components/ui/Toast';
import ProtectedRoute from './components/auth/ProtectedRoute';

function App() {
  return (
    <ToastProvider>
      <ThemeProvider>
        <LanguageProvider>
          <AuthProvider>
            <Router future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
              <Routes>
              <Route path="/login" element={<LoginPage />} />
              <Route path="/forgot-password" element={<ForgotPasswordPage />} />
              <Route path="/reset-password" element={<ResetPasswordPage />} />
              <Route path="/test" element={<TestPage />} />
              <Route path="/client-test" element={<ClientListPage />} />

              <Route path="/" element={<Navigate to="/login" replace />} />

              <Route path="/admin" element={
                <ProtectedRoute requiredRole="ADMIN">
                  <DashboardLayout />
                </ProtectedRoute>
              }>
                <Route index element={<Navigate to="dashboard" replace />} />
                <Route path="dashboard" element={<AdminDashboard />} />
                <Route path="clients" element={<ClientListPage />} />
                <Route path="clients/:id" element={<ClientDetail />} />
                <Route path="projects" element={<ProjectListPage />} />
                <Route path="projects/new" element={<CreateProjectPage />} />
                <Route path="tasks" element={<TaskListPage />} />
                <Route path="approvals" element={<ApprovalsPage />} />
                <Route path="team" element={<TeamPage />} />
                <Route path="timesheets" element={<AdminTimesheetsPage />} />
                <Route path="reports" element={<AdminReportsPage />} />
                <Route path="billing/invoices" element={<InvoicesPage />} />
                <Route path="billing/invoices/create" element={<CreateInvoicePage />} />
                <Route path="billing/invoices/:id" element={<InvoiceDetailPage />} />
                <Route path="payroll" element={<PayrollPage />} />
                <Route path="availability" element={<AvailabilityPage />} />
                <Route path="settings" element={<SettingsPage />} />
              </Route>

              <Route path="/employee" element={
                <ProtectedRoute requiredRole="EMPLOYEE">
                  <EmployeeLayout />
                </ProtectedRoute>
              }>
                <Route path="dashboard" element={<EmployeeDashboard />} />
                <Route path="timer" element={<TimerPage />} />
                <Route path="timesheet" element={<TimesheetPage />} />
                <Route path="projects" element={<MyProjectsPage />} />
                <Route path="reports" element={<MyReportsPage />} />
              </Route>
            </Routes>
            <ToastContainer />
          </Router>
        </AuthProvider>
      </LanguageProvider>
    </ThemeProvider>
  </ToastProvider>
  );
}

export default App;
