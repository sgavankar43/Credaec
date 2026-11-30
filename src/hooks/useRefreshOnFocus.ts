import { useEffect, useRef } from 'react';

// Re-fetches data when the window regains focus or the tab becomes visible,
// plus on a fixed interval while the tab is visible — keeps multi-device
// data in sync without manual page reloads.
export function useRefreshOnFocus(refresh: () => void, intervalMs = 60000) {
    const refreshRef = useRef(refresh);

    useEffect(() => {
        refreshRef.current = refresh;
    });

    useEffect(() => {
        const onVisible = () => {
            if (document.visibilityState === 'visible') {
                refreshRef.current();
            }
        };

        window.addEventListener('focus', onVisible);
        document.addEventListener('visibilitychange', onVisible);
        const intervalId = intervalMs > 0 ? window.setInterval(onVisible, intervalMs) : null;

        return () => {
            window.removeEventListener('focus', onVisible);
            document.removeEventListener('visibilitychange', onVisible);
            if (intervalId !== null) window.clearInterval(intervalId);
        };
    }, [intervalMs]);
}
