import { Component, type ReactNode } from 'react'

export default class ErrorBoundary extends Component<{ children: ReactNode }, { err: string | null }> {
  state = { err: null as string | null }
  static getDerivedStateFromError(e: unknown) { return { err: String(e) } }
  render() {
    if (this.state.err) {
      return (
        <div className="max-w-3xl mx-auto px-4 py-16 text-center">
          <h1 className="font-display text-3xl text-glow">The tap ran dry</h1>
          <p className="text-mute mt-2">Something broke on our side. Your funds are safe in the realm.</p>
          <button className="btn btn-primary mt-6" onClick={() => { window.location.hash = '#/'; window.location.reload() }}>Back to the board</button>
        </div>
      )
    }
    return this.props.children
  }
}
