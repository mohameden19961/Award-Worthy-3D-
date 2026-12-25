import { Component, useState, type ErrorInfo, type ReactNode } from 'react';
import { PageLoading } from '@/components/ui/LoadingScreen';
import { reloadFresh, reloadIfStale } from '@/lib/recover';
import styles from './ErrorBoundary.module.css';

interface Props {
  children: ReactNode;
  fallback: (error: Error, retry: () => void) => ReactNode;
  /** Changing this clears the error, e.g. on navigation. */
  resetKey?: unknown;
  /** Shown while a missing file is fetched again, just before the page reloads by itself. */
  waiting?: ReactNode;
}

interface State {
  error: Error | null;
  recovering: boolean;
  resetKey: unknown;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null, recovering: false, resetKey: this.props.resetKey };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  static getDerivedStateFromProps(props: Props, state: State) {
    return props.resetKey === state.resetKey ? null : { error: null, recovering: false, resetKey: props.resetKey };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    if (reloadIfStale(error)) return this.setState({ recovering: true });
    // The only record there is. The site has no server to report to.
    console.error('[gravity-lab]', error, info.componentStack);
  }

  retry = () => this.setState({ error: null });

  render() {
    if (this.state.recovering) return this.props.waiting ?? null;
    return this.state.error ? this.props.fallback(this.state.error, this.retry) : this.props.children;
  }
}

/** Fetching the files again can take a moment on a slow line, so the button says that it is at work. */
export function ReloadButton({ className }: { className?: string }) {
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      className={className}
      aria-disabled={busy}
      onClick={() => {
        if (busy) return;
        setBusy(true);
        void reloadFresh();
      }}
    >
      {busy ? 'Reloading' : 'Reload the page'}
    </button>
  );
}

const pageFallback = () => (
  <div className={styles.page} role="alert">
    <h1 className="display">This page didn’t load.</h1>
    <p className="lead">The connection may have dropped, or the site was updated while you were reading. Reloading fixes both.</p>
    <ReloadButton className={styles.retry} />
  </div>
);

export function PageErrorBoundary({ children, resetKey }: { children: ReactNode; resetKey: unknown }) {
  return (
    <ErrorBoundary resetKey={resetKey} fallback={pageFallback} waiting={<PageLoading />}>
      {children}
    </ErrorBoundary>
  );
}
