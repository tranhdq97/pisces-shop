import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useMutation } from '@tanstack/react-query'
import { apiErr } from '../api/apiErr'
import { resetPassword } from '../api/auth'
import AuthCard from '../components/AuthCard'
import Button from '../components/Button'
import Input from '../components/Input'
import Notice from '../components/Notice'
import PasswordInput from '../components/PasswordInput'
import { useT } from '../i18n'
import { noToast } from '../lib/noToast'

export default function ForgotPassword() {
  const { t } = useT()
  const [form, setForm] = useState({ email: '', token: '', password: '', confirm: '' })
  const field = (key) => ({ value: form[key], onChange: (e) => setForm({ ...form, [key]: e.target.value }), required: true })
  const mismatch = form.confirm !== '' && form.confirm !== form.password

  const resetMut = useMutation({
    mutationFn: () => resetPassword({ email: form.email, token: form.token.trim().toUpperCase(), new_password: form.password }),
    onError: noToast,
  })

  return (
    <AuthCard
      subtitle={t('forgot.subtitle')}
      footer={<Link to="/login" className="py-2.5 font-medium text-brand-600 hover:underline">{t('forgot.back_to_login')}</Link>}
    >
      {resetMut.isSuccess ? (
        <div role="status" className="space-y-1 text-sm">
          <p className="font-semibold text-slate-800">{t('forgot.success_title')}</p>
          <p className="text-muted">{t('forgot.success_msg')}</p>
        </div>
      ) : (
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (!mismatch) resetMut.mutate() }}>
          <Input label={t('forgot.email_label')} type="email" autoComplete="username" autoFocus {...field('email')} />
          <Input
            label={t('forgot.token_label')} placeholder={t('forgot.token_ph')} maxLength={8} minLength={8}
            autoComplete="one-time-code" autoCapitalize="characters" className="font-mono uppercase tracking-widest" {...field('token')}
          />
          <PasswordInput label={t('forgot.new_pw_label')} autoComplete="new-password" minLength={8} {...field('password')} />
          <PasswordInput
            label={t('forgot.confirm_pw_label')} autoComplete="new-password" {...field('confirm')}
            error={mismatch ? t('forgot.err_pw_match') : undefined}
          />
          <Notice tone="error">{resetMut.error && apiErr(resetMut.error, t)}</Notice>
          <Button type="submit" className="w-full justify-center" disabled={resetMut.isPending || mismatch}>
            {t(resetMut.isPending ? 'forgot.submitting' : 'forgot.submit_btn')}
          </Button>
        </form>
      )}
    </AuthCard>
  )
}
