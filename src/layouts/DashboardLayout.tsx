import React, { useState } from 'react';
import { Outlet } from 'react-router-dom';
import Sidebar from '../components/layout/Sidebar';
import Header from '../components/layout/Header';
import { AppErrorBoundary } from '../components/auth/AppErrorBoundary';

const DashboardLayout: React.FC = () => {
    const [mobileNavOpen, setMobileNavOpen] = useState(false);

    return (
        <div className="flex h-screen bg-paper-2 text-ink">
            <Sidebar mobileOpen={mobileNavOpen} onClose={() => setMobileNavOpen(false)} />

            <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
                <Header onMenuOpen={() => setMobileNavOpen(true)} />

                <main className="flex-1 overflow-y-auto px-6 py-6 lg:px-8">
                    <AppErrorBoundary>
                        <Outlet />
                    </AppErrorBoundary>
                </main>
            </div>
        </div>
    );
};

export default DashboardLayout;
