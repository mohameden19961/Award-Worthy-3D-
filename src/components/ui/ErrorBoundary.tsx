import { Component, type ErrorInfo, type ReactNode } from 'react';
import { reloadIfStale } from '@/lib/recover';
import styles from './ErrorBoundary.module.css';

interface Props {
  children: ReactNode;
  fallback: (error: Error, retry: () => void) => ReactNode;
  /** Changing this clears the error, e.g. on navigation. */
  resetKey?: unknown;
}

interface State {
  error: Error | null;
  resetKey: unknown;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null, resetKey: this.props.resetKey };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  static getDerivedStateFromProps(props: Props, state: State) {
    return props.resetKey === state.resetKey ? null : { error: null, resetKey: props.resetKey };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    if (reloadIfStale(error)) return;
    // The only record there is. The site has no server to report to.
    console.error('[gravity-lab]', error, info.componentStack);
  }

  retry = () => this.setState({ error: null });

  render() {
    return this.state.error ? this.props.fallback(this.state.error, this.retry) : this.props.children;
  }
}

const pageFallback = () => (
  <div className={styles.page} role="alert">
    <h1 className="display">This page didn’t load.</h1>
    <p className="lead">The connection may have dropped, or the site was updated while you were reading. Reloading fixes both.</p>
    <button type="button" className={styles.retry} onClick={() => window.location.reload()}>
      Reload the page
    </button>
  </div>
);

export function PageErrorBoundary({ children, resetKey }: { children: ReactNode; resetKey: unknown }) {
  return (
    <ErrorBoundary resetKey={resetKey} fallback={pageFallback}>
      {children}
    </ErrorBoundary>
  );
}
