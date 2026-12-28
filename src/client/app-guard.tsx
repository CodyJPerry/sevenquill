import { Component, type ReactNode } from 'react';

/** Says something useful if the app itself breaks, instead of leaving a blank page. */
export class AppGuard extends Component<{ children: ReactNode }, { hasFailed: boolean }> {
  override state = { hasFailed: false };
  static getDerivedStateFromError = () => ({ hasFailed: true });
  override render() {
    if (!this.state.hasFailed) return this.props.children;
    return (
      <main className="message" role="alert">
        <h1>Something went wrong here</h1>
        <p>Everything already saved is safe. Reload to carry on.</p>
        <button className="go" onClick={() => location.reload()}>Reload</button>
      </main>
    );
  }
}
