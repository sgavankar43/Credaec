const API_BASE = '/api';
const REQUEST_TIMEOUT_MS = 20000;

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

let refreshPromise: Promise<boolean> | null = null;

function performRefresh(): Promise<boolean> {
    if (!refreshToken) return Promise.resolve(false);
    return fetch(`${API_BASE}/auth/refresh-token`, {
        method: 'POST',
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken }),
    })
        .then(async (res) => {
            if (!res.ok) return false;
            const data = await res.json();
            // Refresh tokens rotate on use, so the replacement must be stored
            // or the next refresh would replay a token the server just revoked.
            setTokens(data.accessToken, data.refreshToken || refreshToken);
            return true;
        })
        .catch(() => false);
}

async function refreshAccessToken(): Promise<boolean> {
    if (!refreshToken) return false;
    // Parallel 401s share one refresh call — a second call with the same
    // rotating token would be rejected and force a spurious logout.
    if (!refreshPromise) {
        refreshPromise = performRefresh().finally(() => {
            refreshPromise = null;
        });
    }
    return refreshPromise;
}

interface ApiOptions extends Omit<RequestInit, 'body' | 'headers'> {
    body?: unknown;
    headers?: Record<string, string>;
}

async function apiFetch<T>(path: string, options: ApiOptions = {}): Promise<T> {
    const { body, headers: extraHeaders, ...rest } = options;
    const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        ...(extraHeaders || {}),
    };

    if (accessToken) {
        headers['Authorization'] = `Bearer ${accessToken}`;
    }

    // Bodies are resolved per attempt: a body factory such as logout's must
    // read the rotated refresh token after a refresh, not the spent one.
    const send = () => fetch(`${API_BASE}${path}`, {
        ...rest,
        signal: rest.signal || AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        headers,
        body: body === undefined ? undefined : JSON.stringify(typeof body === 'function' ? (body as () => unknown)() : body),
    });

    let res = await send();

    if (res.status === 401 && accessToken) {
        const refreshed = await refreshAccessToken();
        if (refreshed) {
            headers['Authorization'] = `Bearer ${accessToken}`;
            res = await send();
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
        apiFetch<T>(path, { method: 'POST', body }),
    put: <T>(path: string, body?: unknown) =>
        apiFetch<T>(path, { method: 'PUT', body }),
    patch: <T>(path: string, body?: unknown) =>
        apiFetch<T>(path, { method: 'PATCH', body }),
    delete: <T>(path: string) => apiFetch<T>(path, { method: 'DELETE' }),
};

export async function logoutSession(): Promise<void> {
    try {
        await apiFetch('/auth/logout', {
            method: 'POST',
            body: () => ({ refreshToken }),
        });
    } catch {
        // Revocation is best effort; the local session is cleared regardless.
    } finally {
        clearTokens();
    }
}
