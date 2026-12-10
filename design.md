# Design: Credence Timesheet ERP

The locked system. Every Hallmark run reads this first and pages share it. Change it on purpose; the file is the rule.

## System
- Genre: modern-minimal
- Shape of the first page: app screen (split architectural entry for `/login`, rail + top bar workspace for `/admin/*` and `/employee/*`)
- Theme: brand (Credence AEC Innovations — architectural navy rail, daylight stone paper, restrained signal blue and amber)
- Axes: light/grotesk-sans/chromatic-blue · posture: restrained

## Tokens
`src/tokens.css` is the source of truth. The roles:
```css
:root {
  --color-paper: oklch(99.2% 0.003 248); --color-paper-2: oklch(96.8% 0.006 248); --color-paper-3: oklch(93.8% 0.009 248);
  --color-ink: oklch(20% 0.022 252); --color-ink-2: oklch(34% 0.02 252); --color-muted: oklch(48.5% 0.018 250);
  --color-rule: oklch(89% 0.008 248); --color-rule-2: oklch(81% 0.012 248);
  --color-rail: oklch(25% 0.075 253); --color-rail-2: oklch(20% 0.065 253);
  --color-accent: oklch(48% 0.145 247); --color-accent-ink: oklch(98.5% 0.004 248); --color-focus: oklch(48% 0.18 247);
  --color-signal: oklch(73% 0.165 62); --color-signal-ink: oklch(24% 0.035 55);
  --font-display: "IBM Plex Sans", ui-sans-serif, system-ui, sans-serif;
  --font-body: "IBM Plex Sans", ui-sans-serif, system-ui, sans-serif;
  --font-outlier: "IBM Plex Mono", ui-monospace, monospace;
  --radius-card: 6px; --radius-input: 4px; --radius-pill: 999px; --rule-hair: 1px; --shadow-card: none;
}
```
The spacing scale, type scale (1.2 app ratio), easings, and durations live in `src/tokens.css`.

## Layout & Anti-Box Discipline
- **No boxy card bloat:** Metric summaries use `.erp-ledger` (1px vertical and horizontal hairlines inside one ruled strip) instead of disconnected icon-tile cards.
- **Surface ladder:** Workspace ground (`--color-paper-2`) → hairline-ruled containers (`--color-paper` + `1px solid var(--color-rule)`, `6px` radius, zero drop shadow) → recessed wells (`--color-paper-3`). Never nest a card inside a card, and never combine borders with wide shadows.
- **Typography & Labels:** `IBM Plex Sans` (`400`, `500`, `600`) across all UI; `IBM Plex Mono` (`400`, `500`) strictly for live clock timers, durations, and IDs. All labels, table headers, and nav items are sentence case, untracked—never uppercase tracked caps or eyebrows. All numeric cells use `tabular-nums` (`.num`).

## Controls
- Primary: `.erp-btn-primary` (`--color-accent` fill, `--color-accent-ink` text, `4px` radius, `36px` app height, `40px` auth height)
- Secondary: `.erp-btn-secondary` (`--color-paper` surface, `1px solid var(--color-rule-2)` border, same radius and height)
- Inputs: `.erp-input` / `.erp-select`, `1px solid var(--color-rule-2)` border, inset instant `:focus-visible` ring (`2px solid var(--color-focus)`), matching control height.

## Motion
- Character: brisk and functional (`--dur-micro: 120ms`, `--dur-short: 220ms`, `--ease-out`); `transition-colors`, `transition-opacity`, or `transition-transform` only (never `transition: all`). Under `prefers-reduced-motion: reduce`, all transitions settle at once.

## Exports
`src/tokens.css` mapped into `tailwind.config.cjs` and `@layer components` in `src/index.css`.
