'use client'
import React from 'react'
import { reportError } from '../lib/errorReporting'

interface Props {
  children: React.ReactNode
  /**
   * Shown in place of the children after a render error. A function receives a
   * `reset` callback so a section can offer its own retry. Fallbacks are
   * written by us, never derived from the error, so they leak nothing.
   */
  fallback?: React.ReactNode | ((reset: () => void) => React.ReactNode)
  /** Tags the error report so section failures can be told apart. */
  section?: string
}

interface State {
  hasError: boolean
  error: Error | null
  isOffline: boolean
}

export class ErrorBoundary extends React.Component<Props, State> {
  constructor(props: Props) {
    super(props)
    this.state = { hasError: false, error: null, isOffline: false }
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error, isOffline: false }
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    console.error('ErrorBoundary caught an error:', error, errorInfo)
    reportError(error, {
      kind: 'render',
      ...(this.props.section ? { context: { section: this.props.section } } : {}),
    })
  }

  componentDidMount() {
    if (typeof window !== 'undefined') {
      window.addEventListener('online', this.handleOnline)
      window.addEventListener('offline', this.handleOffline)
    }
  }

  componentWillUnmount() {
    if (typeof window !== 'undefined') {
      window.removeEventListener('online', this.handleOnline)
      window.removeEventListener('offline', this.handleOffline)
    }
  }

  handleOnline = () => {
    this.setState({ isOffline: false })
    if (this.state.hasError) {
      this.reset()
    }
  }

  handleOffline = () => {
    this.setState({ isOffline: true })
  }

  reset = () => {
    this.setState({ hasError: false, error: null })
  }

  render() {
    if (this.state.hasError) {
      // A section-level fallback keeps the rest of the page usable. Without one,
      // show a generic message: never the error itself.
      const { fallback } = this.props
      if (typeof fallback === 'function') return fallback(this.reset)
      if (fallback !== undefined) return fallback
      return <div>Something went wrong. Please try again.</div>
      return this.props.fallback ?? <div>Something went wrong. Please try again.</div>
    }

    return (
      <>
        {this.state.isOffline && (
          <div
            style={{
              position: 'sticky',
              top: 0,
              width: '100%',
              padding: '0.5rem',
              textAlign: 'center',
              background: '#fff3cd',
              color: '#856404',
              fontSize: '0.9rem',
              zIndex: 1000,
              borderBottom: '1px solid #ffc107',
            }}
            role="banner"
          >
            Offline — Stellar cached data
          </div>
        )}
        {this.props.children}
      </>
    )
  }
}
