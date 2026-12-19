import React, { useState } from 'react';
import { Outlet } from 'react-router-dom';
import EmployeeSidebar from '../components/layout/EmployeeSidebar';
import Header from '../components/layout/Header';
import { TimerProvider } from '../context/TimerContext';
import { AppErrorBoundary } from '../components/auth/AppErrorBoundary';

const EmployeeLayout: React.FC = () => {
    const [mobileNavOpen, setMobileNavOpen] = useState(false);

    return (
        <TimerProvider>
            <div className="flex h-screen bg-paper-2 text-ink">
                <EmployeeSidebar mobileOpen={mobileNavOpen} onClose={() => setMobileNavOpen(false)} />
                <div className="flex-1 flex flex-col min-w-0 overflow-hidden bg-paper-2">
                    <Header onMenuOpen={() => setMobileNavOpen(true)} />
                    <main className="flex-1 overflow-y-auto px-6 py-6 lg:px-8">
                        <AppErrorBoundary>
                            <Outlet />
                        </AppErrorBoundary>
                    </main>
                </div>
            </div>
        </TimerProvider>
    );
};

export default EmployeeLayout;
