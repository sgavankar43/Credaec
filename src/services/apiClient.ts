const API_BASE = '/api';

let accessToken: string | null = localStorage.getItem('credence_token');
let refreshToken: string | null = localStorage.getItem('credence_refresh_token');

export function setTokens(access: string | null, refresh: string | null) {
    accessToken = access;
    refreshToken = refresh;
    if (access) localStorage.setItem('credence_token', access);
    else localStorage.removeItem('credence_token');
    if (refresh) localStorage.setItem('credence_refresh_token', refresh);
    else localStorage.removeItem('credence_refresh_token');
}

export function clearTokens() {
    setTokens(null, null);
}

async function refreshAccessToken(): Promise<boolean> {
    if (!refreshToken) return false;
    try {
        const res = await fetch(`${API_BASE}/auth/refresh-token`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ refreshToken }),
        });
        if (!res.ok) return false;
        const data = await res.json();
        accessToken = data.accessToken;
        localStorage.setItem('credence_token', data.accessToken);
        return true;
    } catch {
        return false;
    }
}

async function apiFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
    const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        ...(options.headers as Record<string, string> || {}),
    };

    if (accessToken) {
        headers['Authorization'] = `Bearer ${accessToken}`;
    }

    let res = await fetch(`${API_BASE}${path}`, { ...options, headers });

    if (res.status === 401 && accessToken) {
        const refreshed = await refreshAccessToken();
        if (refreshed) {
            headers['Authorization'] = `Bearer ${accessToken}`;
            res = await fetch(`${API_BASE}${path}`, { ...options, headers });
        } else {
            clearTokens();
            window.dispatchEvent(new CustomEvent('auth:logout'));
            throw new Error('Session expired');
        }
    }

    if (!res.ok) {
        const error = await res.json().catch(() => ({ error: 'Request failed' }));
        throw new Error(error.error || `HTTP ${res.status}`);
    }

    return res.json();
}

export const apiClient = {
    get: <T>(path: string) => apiFetch<T>(path),
    post: <T>(path: string, body?: unknown) =>
        apiFetch<T>(path, { method: 'POST', body: body ? JSON.stringify(body) : undefined }),
    put: <T>(path: string, body?: unknown) =>
        apiFetch<T>(path, { method: 'PUT', body: body ? JSON.stringify(body) : undefined }),
    delete: <T>(path: string) => apiFetch<T>(path, { method: 'DELETE' }),
};
