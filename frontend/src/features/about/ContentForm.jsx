import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { apiErr } from '../../api/apiErr'
import { putAbout } from '../../api/about'
import Button from '../../components/Button'
import Card from '../../components/Card'
import Input, { Textarea } from '../../components/Input'
import Notice from '../../components/Notice'
import { useT } from '../../i18n'
import { noToast } from '../../lib/noToast'
import { toast } from '../../lib/toast'

const INTROS = ['restaurant_intro', 'workshop_intro']
const OPTIONAL = ['contact_phone', 'contact_email', 'contact_address', 'social_facebook_url', 'social_zalo_phone', 'social_tiktok_url']

/** Starts from `about` once: a background refresh or an upload never overwrites what is being typed. */
export default function ContentForm({ about }) {
  const { t } = useT()
  const qc = useQueryClient()
  const [form, setForm] = useState(() => Object.fromEntries([...INTROS, ...OPTIONAL].map((key) => [key, about[key] ?? ''])))
  const field = (key) => ({ value: form[key], onChange: (e) => setForm((f) => ({ ...f, [key]: e.target.value })) })
  const dirty = Object.keys(form).some((key) => form[key].trim() !== (about[key] ?? '').trim())

  const saveMut = useMutation({
    mutationFn: () => putAbout({
      ...Object.fromEntries(INTROS.map((key) => [key, form[key]])),
      ...Object.fromEntries(OPTIONAL.map((key) => [key, form[key].trim() || null])),
    }),
    onSuccess: (saved) => { qc.setQueryData(['about-public'], saved); toast.success(t('common.saved')) },
    onError: noToast,
  })

  return (
    <Card className="p-5">
      <form className="space-y-6" onSubmit={(e) => { e.preventDefault(); saveMut.mutate() }}>
        <section className="space-y-4">
          <h2 className="font-semibold text-slate-800">{t('about_admin.section_copy')}</h2>
          <Textarea label={t('about_admin.restaurant_intro')} rows={5} {...field('restaurant_intro')} />
          <Textarea label={t('about_admin.workshop_intro')} rows={5} {...field('workshop_intro')} />
        </section>
        <section className="space-y-4">
          <h2 className="font-semibold text-slate-800">{t('about_admin.section_contact')}</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label={t('home.contact_phone')} type="tel" maxLength={64} {...field('contact_phone')} />
            <Input label={t('home.contact_email')} type="email" maxLength={255} {...field('contact_email')} />
          </div>
          <Textarea label={t('home.contact_address')} rows={3} {...field('contact_address')} />
        </section>
        <section className="space-y-4">
          <h2 className="font-semibold text-slate-800">{t('about_admin.section_social')}</h2>
          <Input label={t('about_admin.social_facebook')} type="url" maxLength={512} placeholder="https://www.facebook.com/…" {...field('social_facebook_url')} />
          <Input label={t('about_admin.social_tiktok')} type="url" maxLength={512} placeholder="https://www.tiktok.com/@…" {...field('social_tiktok_url')} />
          <div>
            <Input label={t('about_admin.social_zalo')} type="tel" maxLength={64} placeholder="84912345678" {...field('social_zalo_phone')} />
            <p className="mt-1 text-xs text-muted">{t('about_admin.social_zalo_hint')}</p>
          </div>
        </section>
        <Notice tone="error">{saveMut.error && apiErr(saveMut.error, t)}</Notice>
        <div className="flex items-center gap-3">
          <Button type="submit" disabled={!dirty || saveMut.isPending}>{saveMut.isPending ? t('common.saving') : t('common.save')}</Button>
          {dirty && <span className="text-sm text-amber-800">{t('common.unsaved')}</span>}
        </div>
      </form>
    </Card>
  )
}
