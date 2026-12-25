import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQuery } from '@tanstack/react-query'
import { apiErr } from '../api/apiErr'
import { register } from '../api/auth'
import { getAssignableRoles } from '../api/roles'
import AuthCard from '../components/AuthCard'
import Button from '../components/Button'
import Input, { Select } from '../components/Input'
import Notice from '../components/Notice'
import PasswordInput from '../components/PasswordInput'
import { useT } from '../i18n'
import { noToast } from '../lib/noToast'

export default function Register() {
  const { t } = useT()
  const [form, setForm] = useState({ full_name: '', email: '', password: '', confirm: '', role: 'waiter' })
  const field = (key) => ({ value: form[key], onChange: (e) => setForm({ ...form, [key]: e.target.value }), required: true })
  const { data: roles = ['waiter'] } = useQuery({ queryKey: ['assignable-roles'], queryFn: getAssignableRoles })
  // "waiter" can be deleted, so fall back to a role that exists.
  const role = roles.includes(form.role) ? form.role : roles[0]
  const mismatch = form.confirm !== '' && form.confirm !== form.password

  const registerMut = useMutation({
    mutationFn: () => register({ full_name: form.full_name.trim(), email: form.email, password: form.password, role }),
    onError: noToast,
  })

  return (
    <AuthCard
      subtitle={t('register.subtitle')}
      footer={(
        <p>
          {t('register.have_account')}{' '}
          <Link to="/login" className="inline-block py-2.5 font-medium text-brand-600 hover:underline">{t('register.signin_link')}</Link>
        </p>
      )}
    >
      {registerMut.isSuccess ? <p role="status" className="text-sm leading-relaxed text-slate-700">{t('register.pending_msg')}</p> : (
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (!mismatch) registerMut.mutate() }}>
          <Input label={t('register.full_name')} autoComplete="name" minLength={2} maxLength={100} autoFocus {...field('full_name')} />
          <Input label={t('login.email')} type="email" autoComplete="email" {...field('email')} />
          <Select label={t('common.role')} {...field('role')} value={role}>
            {roles.map((r) => <option key={r} value={r}>{r}</option>)}
          </Select>
          <PasswordInput label={t('register.password_min')} autoComplete="new-password" minLength={8} {...field('password')} />
          <PasswordInput
            label={t('register.pw_confirm')} autoComplete="new-password" {...field('confirm')}
            error={mismatch ? t('register.err_pw_match') : undefined}
          />
          <Notice tone="error">{registerMut.error && apiErr(registerMut.error, t)}</Notice>
          <Button type="submit" className="w-full justify-center" disabled={registerMut.isPending || mismatch}>
            {t(registerMut.isPending ? 'register.btn_creating' : 'register.btn')}
          </Button>
        </form>
      )}
    </AuthCard>
  )
}
