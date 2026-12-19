import { useCallback, useEffect, useRef } from 'react';

// Re-fetches data when the window regains focus or the tab becomes visible,
// plus on a fixed interval while the tab is visible — keeps multi-device
// data in sync without manual page reloads.
export function useRefreshOnFocus(refresh: () => void | Promise<void>, intervalMs = 60000) {
    const refreshRef = useRef(refresh);
    const inFlightRef = useRef(false);

    useEffect(() => {
        refreshRef.current = refresh;
    });

    const runRefresh = useCallback(async () => {
        if (document.visibilityState !== 'visible' || inFlightRef.current) return;
        inFlightRef.current = true;
        try {
            await refreshRef.current();
        } finally {
            inFlightRef.current = false;
        }
    }, []);

    useEffect(() => {
        const onVisible = () => {
            if (document.visibilityState === 'visible') {
                void runRefresh();
            }
        };

        window.addEventListener('focus', onVisible);
        document.addEventListener('visibilitychange', onVisible);
        const intervalId = intervalMs > 0 ? window.setInterval(onVisible, intervalMs) : null;
        void runRefresh();

        return () => {
            window.removeEventListener('focus', onVisible);
            document.removeEventListener('visibilitychange', onVisible);
            if (intervalId !== null) window.clearInterval(intervalId);
        };
    }, [intervalMs, runRefresh]);
}
