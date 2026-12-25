import { Component } from 'react'
import { useLocation } from 'react-router-dom'
import { useT } from '../i18n'
import Button from './Button'

class Boundary extends Component {
  state = { error: null }

  static getDerivedStateFromError(error) {
    return { error }
  }

  componentDidUpdate(prev) {
    // Moving to another page is a fresh start.
    if (this.state.error && prev.resetKey !== this.props.resetKey) this.setState({ error: null })
  }

  render() {
    return this.state.error ? this.props.fallback : this.props.children
  }
}

/** Also catches a page chunk that no longer exists after a deploy; reloading fetches the new version. */
export default function ErrorBoundary({ children }) {
  const { t } = useT()
  const { pathname } = useLocation()
  return (
    <Boundary
      resetKey={pathname}
      fallback={
        <div className="flex flex-col items-center gap-4 px-4 py-20 text-center">
          <p className="text-sm text-slate-600">{t('common.page_crashed')}</p>
          <Button onClick={() => window.location.reload()}>{t('common.reload')}</Button>
        </div>
      }
    >
      {children}
    </Boundary>
  )
}
