import { apiClient } from './apiClient';
import type { CalendarEvent, CalendarEventType } from '../types/schema';

export interface CalendarEventInput {
    title: string;
    description?: string;
    eventDate: string;
    startTime?: string | null;
    endTime?: string | null;
    isAllDay?: boolean;
    eventType: CalendarEventType;
    location?: string;
    projectId?: string | null;
}

export const calendarService = {
    async listEvents(params?: {
        month?: string;
        startDate?: string;
        endDate?: string;
        date?: string;
        eventType?: CalendarEventType;
    }): Promise<CalendarEvent[]> {
        const search = new URLSearchParams();
        if (params?.month) search.set('month', params.month);
        if (params?.startDate) search.set('startDate', params.startDate);
        if (params?.endDate) search.set('endDate', params.endDate);
        if (params?.date) search.set('date', params.date);
        if (params?.eventType) search.set('eventType', params.eventType);
        const qs = search.toString();
        return apiClient.get<CalendarEvent[]>(`/calendar${qs ? `?${qs}` : ''}`);
    },

    async getEvent(id: string): Promise<CalendarEvent> {
        return apiClient.get<CalendarEvent>(`/calendar/${encodeURIComponent(id)}`);
    },

    async createEvent(payload: CalendarEventInput): Promise<CalendarEvent> {
        return apiClient.post<CalendarEvent>('/calendar', payload);
    },

    async updateEvent(id: string, payload: Partial<CalendarEventInput>): Promise<CalendarEvent> {
        return apiClient.put<CalendarEvent>(`/calendar/${encodeURIComponent(id)}`, payload);
    },

    async deleteEvent(id: string): Promise<{ success: boolean }> {
        return apiClient.delete(`/calendar/${encodeURIComponent(id)}`);
    },
};
