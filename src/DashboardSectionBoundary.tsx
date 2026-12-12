import { Component, type ErrorInfo, type ReactNode } from 'react'

type Props = { children: ReactNode; title?: string }
type State = { hasError: boolean; message: string }

export default class DashboardSectionBoundary extends Component<Props, State> {
  state: State = { hasError: false, message: '' }

  static getDerivedStateFromError(error: unknown): State {
    return {
      hasError: true,
      message: error instanceof Error ? error.message : 'An unexpected display error occurred.',
    }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Rivantoq dashboard section failed:', this.props.title || 'Application', error, info.componentStack)
  }

  render() {
    if (this.state.hasError) {
      return (
        <section role="alert" style={{ margin: '14px 0', padding: 18, border: '1px solid #fecaca', borderRadius: 14, background: '#fff7f7', color: '#7f1d1d' }}>
          <h3 style={{ margin: '0 0 8px', fontSize: 16 }}>{this.props.title || 'This section'} could not be opened</h3>
          <p style={{ margin: 0, fontSize: 13, lineHeight: 1.6 }}>The rest of your Rivantoq dashboard is still available. Reload this section or contact support with this message: {this.state.message.slice(0, 240)}</p>
          <button type="button" onClick={() => this.setState({ hasError: false, message: '' })} style={{ marginTop: 12, padding: '9px 13px', border: '1px solid #b91c1c', borderRadius: 9, background: '#fff', color: '#7f1d1d', fontWeight: 700 }}>Try this section again</button>
        </section>
      )
    }
    return this.props.children
  }
}
