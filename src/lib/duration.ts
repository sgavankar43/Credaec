export interface DurationFields {
    durationMs?: number;
    durationSeconds?: number;
    durationMinutes?: number;
}

/** Exact duration of an entry in milliseconds, preferring the most precise field available. */
export function durationToMs(item: DurationFields): number {
    if (typeof item.durationMs === 'number' && Number.isFinite(item.durationMs)) return item.durationMs;
    if (typeof item.durationSeconds === 'number' && Number.isFinite(item.durationSeconds)) return item.durationSeconds * 1000;
    if (typeof item.durationMinutes === 'number' && Number.isFinite(item.durationMinutes)) return item.durationMinutes * 60000;
    return 0;
}

/** Exact duration of an entry in seconds — no flooring, no rounding to whole minutes. */
export function durationToSeconds(item: DurationFields): number {
    return durationToMs(item) / 1000;
}

/** HH:MM:SS for the live timer. */
export function formatClock(totalSeconds: number): string {
    const total = Math.max(0, Math.floor(totalSeconds));
    const h = Math.floor(total / 3600).toString().padStart(2, '0');
    const m = Math.floor((total % 3600) / 60).toString().padStart(2, '0');
    const s = (total % 60).toString().padStart(2, '0');
    return `${h}:${m}:${s}`;
}

/**
 * Human-readable exact duration: "1h 05m 32s", "12m 34s", "34s".
 * Seconds are omitted only when they are exactly zero.
 */
export function formatDuration(totalSeconds: number, options: { showSeconds?: boolean } = {}): string {
    const showSeconds = options.showSeconds !== false;
    const total = Math.max(0, Math.round(totalSeconds));
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;

    const parts: string[] = [];
    if (h > 0) parts.push(`${h}h`);
    if (m > 0 || h > 0) parts.push(`${h > 0 ? String(m).padStart(2, '0') : m}m`);
    if (showSeconds && (s > 0 || parts.length === 0)) parts.push(`${s}s`);
    return parts.join(' ');
}

/** Decimal hours with exact 2-decimal precision (only formatted, never stored). */
export function formatHoursFromSeconds(totalSeconds: number, digits = 2): string {
    return (totalSeconds / 3600).toFixed(digits);
}
