import React from 'react';
import { useLocation } from 'react-router-dom';
import { CompanyCalendar } from '../../components/calendar/CompanyCalendar';
import { useAuth } from '../../hooks/useAuth';

export const CalendarPage: React.FC = () => {
    const { user } = useAuth();
    const location = useLocation();
    const inAdminPortal = !location.pathname.startsWith('/employee');
    const canEdit = user?.role === 'ADMIN' && inAdminPortal;

    return (
        <div className="erp-page">
            <div className="erp-page-header">
                <div>
                    <h1 className="erp-page-title">Calendar</h1>
                    <p className="erp-page-subtitle">
                        {canEdit
                            ? 'Schedule company meetings, project deadlines, milestones, and holidays across the team.'
                            : 'View upcoming company events, meetings, project deadlines, and holidays. Click any date for full details.'}
                    </p>
                </div>
            </div>

            <CompanyCalendar readOnly={!canEdit} />
        </div>
    );
};

export default CalendarPage;
