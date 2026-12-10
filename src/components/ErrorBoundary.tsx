import React from 'react';
import { MaterialIcon } from './ui/MaterialIcon';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let displayMsg = error.message || 'An unexpected application error occurred.';
    try {
      const parsed = JSON.parse(displayMsg) as { error?: string; operationType?: string; path?: string };
      if (parsed && parsed.error) {
        displayMsg = `${parsed.error}${parsed.path ? ` (${parsed.operationType} on ${parsed.path})` : ''}`;
      }
    } catch {
      // plain string message
    }
    return { hasError: true, message: displayMsg };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('Application ErrorBoundary caught error:', error, info.componentStack);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-light-background text-light-on-background flex items-center justify-center p-6">
          <div className="max-w-lg w-full curved-card bg-light-surface border border-light-outline-variant p-6 flex flex-col gap-4 shadow-xl">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-danger-container text-on-danger-container inline-flex items-center justify-center shrink-0">
                <MaterialIcon name="error_outline" className="text-[22px]" />
              </div>
              <div>
                <h1 className="font-headline text-headline-md text-light-on-surface">
                  Workspace Action Interrupted
                </h1>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  A data permission or runtime error stopped this view from rendering.
                </p>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-light-surface-container-low border border-light-outline-variant font-mono text-mono-sm text-light-on-surface break-words">
              {this.state.message}
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => this.setState({ hasError: false, message: '' })}
                className="px-4 py-2 glass-btn text-label-sm font-label cursor-pointer"
              >
                Try Recover
              </button>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="px-5 py-2 glass-btn-primary text-label-sm font-label cursor-pointer"
              >
                Reload Workspace
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
