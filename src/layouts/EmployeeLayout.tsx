import React from 'react';
import { Outlet } from 'react-router-dom';
import EmployeeSidebar from '../components/layout/EmployeeSidebar';
import Header from '../components/layout/Header';
import { TimerProvider } from '../context/TimerContext';

const EmployeeLayout: React.FC = () => {
    return (
        <TimerProvider>
            <div className="flex h-screen bg-surface">
                <EmployeeSidebar />
                <div className="flex-1 flex flex-col min-w-0 bg-surface">
                    <Header />
                    <main className="flex-1 overflow-y-auto p-6">
                        <Outlet />
                    </main>
                </div>
            </div>
        </TimerProvider>
    );
};

export default EmployeeLayout;
