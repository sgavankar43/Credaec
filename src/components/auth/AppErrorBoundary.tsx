import React from 'react';

interface AppErrorBoundaryState {
    hasError: boolean;
}

export class AppErrorBoundary extends React.Component<React.PropsWithChildren, AppErrorBoundaryState> {
    state: AppErrorBoundaryState = { hasError: false };

    static getDerivedStateFromError(): AppErrorBoundaryState {
        return { hasError: true };
    }

    componentDidCatch(error: Error, info: React.ErrorInfo) {
        console.error('Unhandled application render error:', error, info.componentStack);
    }

    render() {
        if (this.state.hasError) {
            return (
                <main className="min-h-screen flex items-center justify-center bg-paper-2 px-6 text-ink">
                    <section className="erp-panel max-w-lg p-8 text-center">
                        <h1 className="text-xl font-semibold">This page ran into a problem</h1>
                        <p className="mt-2 text-sm text-muted-ink">
                            Reload the page to continue. Unsaved changes may need to be entered again.
                        </p>
                        <button
                            type="button"
                            className="erp-btn erp-btn-primary mt-6"
                            onClick={() => window.location.reload()}
                        >
                            Reload page
                        </button>
                    </section>
                </main>
            );
        }

        return this.props.children;
    }
}
