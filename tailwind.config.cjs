/** @type {import('tailwindcss').Config} */
module.exports = {
    content: [
        "./index.html",
        "./src/**/*.{js,ts,jsx,tsx}",
    ],
    theme: {
        extend: {
            colors: {
                paper: 'var(--color-paper)',
                'paper-2': 'var(--color-paper-2)',
                'paper-3': 'var(--color-paper-3)',
                ink: 'var(--color-ink)',
                'ink-2': 'var(--color-ink-2)',
                'muted-ink': 'var(--color-muted)',
                rule: 'var(--color-rule)',
                'rule-2': 'var(--color-rule-2)',

                rail: 'var(--color-rail)',
                'rail-2': 'var(--color-rail-2)',
                'rail-hover': 'var(--color-rail-hover)',
                'rail-active': 'var(--color-rail-active)',
                'rail-ink': 'var(--color-rail-ink)',
                'rail-muted': 'var(--color-rail-muted)',
                'rail-rule': 'var(--color-rail-rule)',

                accent: {
                    DEFAULT: 'var(--color-accent)',
                    hover: 'var(--color-accent-hover)',
                    soft: 'var(--color-accent-soft)',
                    foreground: 'var(--color-accent-ink)',
                },
                signal: {
                    DEFAULT: 'var(--color-signal)',
                    soft: 'var(--color-signal-soft)',
                    ink: 'var(--color-signal-ink)',
                },
                focus: 'var(--color-focus)',
                success: {
                    DEFAULT: 'var(--color-success)',
                    soft: 'var(--color-success-soft)',
                },
                warning: {
                    DEFAULT: 'var(--color-warning)',
                    soft: 'var(--color-warning-soft)',
                },
                error: {
                    DEFAULT: 'var(--color-error)',
                    soft: 'var(--color-error-soft)',
                },

                /* Semantic aliases mapped to Hallmark tokens */
                background: 'var(--color-paper)',
                foreground: 'var(--color-ink)',
                surface: 'var(--color-paper-2)',
                border: 'var(--color-rule)',
                primary: {
                    DEFAULT: 'var(--color-accent)',
                    foreground: 'var(--color-accent-ink)',
                },
                secondary: {
                    DEFAULT: 'var(--color-paper-3)',
                    foreground: 'var(--color-ink)',
                },
                muted: {
                    DEFAULT: 'var(--color-paper-2)',
                    foreground: 'var(--color-muted)',
                },
                destructive: {
                    DEFAULT: 'var(--color-error)',
                    foreground: 'var(--color-accent-ink)',
                },
            },
            fontFamily: {
                sans: ['var(--font-body)'],
                display: ['var(--font-display)'],
                mono: ['var(--font-outlier)'],
            },
            borderRadius: {
                card: 'var(--radius-card)',
                input: 'var(--radius-input)',
            },
            boxShadow: {
                popover: 'var(--shadow-popover)',
            },
        },
    },
    plugins: [],
}
