import { useState } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { apiErr } from '../api/apiErr'
import AuthCard from '../components/AuthCard'
import Button from '../components/Button'
import Input from '../components/Input'
import Notice from '../components/Notice'
import PasswordInput from '../components/PasswordInput'
import { useAuth } from '../hooks/useAuth'
import { useT } from '../i18n'
import { homePath } from '../lib/homePath'

export default function Login() {
  const { login, user } = useAuth()
  const { t } = useT()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  // Covers both a fresh sign-in and opening this page with a session still running.
  if (user) return <Navigate to={homePath(user)} replace />

  const submit = async (e) => {
    e.preventDefault()
    setError('')
    setBusy(true)
    try {
      await login(email, password)
    } catch (err) {
      setError(apiErr(err, t))
      setBusy(false)
    }
  }

  return (
    <AuthCard
      subtitle={t('login.subtitle')}
      footer={(
        <>
          <p>
            {t('login.no_account')}{' '}
            <Link to="/register" className="inline-block py-2.5 font-medium text-brand-600 hover:underline">{t('login.register_link')}</Link>
          </p>
          <Link to="/forgot-password" className="py-2.5 font-medium text-brand-600 hover:underline">{t('login.forgot_pw')}</Link>
        </>
      )}
    >
      <form onSubmit={submit} className="space-y-4">
        <Input label={t('login.email')} type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus />
        <PasswordInput label={t('login.password')} autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        <Notice tone="error">{error}</Notice>
        <Button type="submit" className="w-full justify-center" disabled={busy}>{t(busy ? 'login.signing_in' : 'login.signin')}</Button>
      </form>
    </AuthCard>
  )
}
