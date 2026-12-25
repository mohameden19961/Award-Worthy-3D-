import { Component, type ReactNode } from 'react';
import styles from './ErrorBoundary.module.css';

interface Props {
  children: ReactNode;
  fallback: (error: Error, retry: () => void) => ReactNode;
  /** Changing this clears the error, e.g. on navigation. */
  resetKey?: unknown;
}

export class ErrorBoundary extends Component<Props, { error: Error | null }> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidUpdate(previous: Props) {
    if (this.state.error && previous.resetKey !== this.props.resetKey) this.setState({ error: null });
  }

  render() {
    return this.state.error ? this.props.fallback(this.state.error, () => this.setState({ error: null })) : this.props.children;
  }
}

export function PageErrorBoundary({ children, resetKey }: { children: ReactNode; resetKey: unknown }) {
  return (
    <ErrorBoundary
      resetKey={resetKey}
      fallback={() => (
        <div className={styles.page}>
          <h1 className="display">This page didn’t load.</h1>
          <p className="lead">The connection may have dropped, or the site was updated while you were reading. Reloading fixes both.</p>
          <button type="button" className={styles.retry} onClick={() => window.location.reload()}>
            Reload the page
          </button>
        </div>
      )}
    >
      {children}
    </ErrorBoundary>
  );
}
