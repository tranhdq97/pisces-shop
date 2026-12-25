import { ExternalLink, Mail, MapPin, Phone } from 'lucide-react'
import { useT } from '../../i18n'
import { facebookHref, telHref, zaloChatUrl } from './links'
import SectionCard from './SectionCard'

const quickOutbound =
  'inline-flex items-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold shadow-md transition-colors focus:outline-none focus:ring-2 focus:ring-offset-2 motion-safe:active:scale-[0.98]'

export default function Contact({ data }) {
  const { t } = useT()
  const tel = telHref(data.contact_phone)
  const fbUrl = facebookHref(data.social_facebook_url)
  const zaloUrl = zaloChatUrl(data)
  const showPhoneCard = !!(data.contact_phone?.trim())
  const showQuickCallBtn = !!(tel && !showPhoneCard)
  const hasSocialRow = !!(fbUrl || zaloUrl || showQuickCallBtn)
  const tiktokUrl = (data.social_tiktok_url || '').trim()
  const hasTiktokBlock = !!(tiktokUrl || data.tiktok_qr_url)
  const qrUrl = data.tiktok_qr_url || null

  const hasContactCards =
    !!(data.contact_phone?.trim()) || !!(data.contact_email?.trim()) || !!(data.contact_address?.trim())

  const phoneCardInner = (
    <>
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-brand-100 text-brand-700">
        <Phone size={18} />
      </div>
      <div>
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
          {t('home.contact_phone')}
        </p>
        <p className="mt-0.5 font-semibold text-slate-900">{data.contact_phone}</p>
      </div>
    </>
  )

  const phoneShellClass =
    'flex gap-3 rounded-xl border border-slate-100 bg-gradient-to-br from-white to-slate-50/80 p-4 shadow-sm'

  return (
    <SectionCard style={{ animationDelay: '190ms' }}>
      <div className="flex items-center gap-2 mb-5">
        <span className="h-1 w-8 rounded-full bg-gradient-to-r from-cyan-500 to-brand-500" />
        <h2 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
          {t('home.section_contact')}
        </h2>
      </div>
      <p className="text-sm text-slate-500 mb-5">{t('home.contact_visit')}</p>
      <div className="grid gap-4 sm:grid-cols-2">
        {showPhoneCard && tel && (
          <a
            href={tel}
            className={`${phoneShellClass} hover:border-brand-200/80 hover:shadow-md transition-all`}
          >
            {phoneCardInner}
          </a>
        )}
        {showPhoneCard && !tel && (
          <div className={phoneShellClass}>{phoneCardInner}</div>
        )}
        {data.contact_email && (
          <a
            href={`mailto:${data.contact_email}`}
            className="flex gap-3 rounded-xl border border-slate-100 bg-gradient-to-br from-white to-slate-50/80 p-4 shadow-sm hover:border-brand-200/80 hover:shadow-md transition-all"
          >
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700">
              <Mail size={18} />
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                {t('home.contact_email')}
              </p>
              <p className="mt-0.5 font-semibold text-brand-700 break-all">{data.contact_email}</p>
            </div>
          </a>
        )}
        {data.contact_address && (
          <div className="flex gap-3 rounded-xl border border-slate-100 bg-gradient-to-br from-white to-slate-50/80 p-4 shadow-sm sm:col-span-2">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-amber-100 text-amber-800">
              <MapPin size={18} />
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                {t('home.contact_address')}
              </p>
              <p className="mt-0.5 text-slate-800 whitespace-pre-wrap leading-relaxed">{data.contact_address}</p>
            </div>
          </div>
        )}
        {!hasContactCards && <p className="text-slate-500 sm:col-span-2">{t('home.contact_empty')}</p>}
      </div>

      {hasSocialRow && (
        <div className="mt-6 pt-6 border-t border-slate-200/60">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 mb-3">
            {t('home.social_quick')}
          </p>
          <div className="flex flex-wrap gap-3">
            {fbUrl && (
              <a
                href={fbUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={`${quickOutbound} bg-[#1877F2] text-white hover:bg-[#166fe5] focus:ring-blue-400`}
              >
                {t('home.btn_facebook')}
                <ExternalLink size={15} aria-hidden strokeWidth={2} />
              </a>
            )}
            {zaloUrl && (
              <a
                href={zaloUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={`${quickOutbound} bg-[#0068FF] text-white hover:bg-[#005ce6] focus:ring-sky-400`}
              >
                {t('home.btn_zalo')}
                <ExternalLink size={15} aria-hidden strokeWidth={2} />
              </a>
            )}
            {showQuickCallBtn && (
              <a
                href={tel}
                className={`${quickOutbound} border border-slate-200 bg-white text-slate-900 hover:bg-slate-50 focus:ring-brand-400`}
              >
                <Phone size={16} strokeWidth={2} aria-hidden />
                {t('home.btn_call')}
              </a>
            )}
          </div>
        </div>
      )}

      {hasTiktokBlock && (
        <div className="mt-8 pt-8 border-t border-slate-200/60">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 mb-1">
            {t('home.tiktok_section')}
          </p>
          {tiktokUrl && (
            <a
              href={tiktokUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 mt-2 text-sm font-semibold text-brand-700 hover:text-brand-800 hover:underline"
            >
              {t('home.tiktok_open')}
              <ExternalLink size={15} aria-hidden strokeWidth={2} />
            </a>
          )}
          {qrUrl && (
            <figure className="mt-5">
              <div className="inline-block rounded-2xl border border-slate-200/90 bg-white p-3 shadow-inner shadow-slate-900/5">
                <img
                  src={qrUrl}
                  alt={t('home.tiktok_qr_alt')}
                  loading="lazy"
                  className="mx-auto block h-auto w-full max-w-[min(220px,70vw)] object-contain"
                />
              </div>
              <figcaption className="mt-2 text-center text-xs text-slate-500">
                {t('home.tiktok_qr_caption')}
              </figcaption>
            </figure>
          )}
        </div>
      )}

      <div className="mt-8 rounded-2xl overflow-hidden border border-slate-200/90 bg-slate-100 shadow-lg shadow-slate-900/5 ring-1 ring-slate-200/70">
        <iframe
          title={t('home.map_embed_title')}
          src="https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3834.2969279028507!2d108.14874931101362!3d16.05007428456257!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x3142190877654aa9%3A0xf34ef84ffd3edb4e!2zU29uZyBOZ8awIFF1w6Fu!5e0!3m2!1sen!2sus!4v1778048193139!5m2!1sen!2sus"
          className="block h-[min(450px,55vh)] w-full min-h-[240px] border-0 sm:h-[450px]"
          allowFullScreen
          loading="lazy"
          referrerPolicy="no-referrer-when-downgrade"
        />
      </div>
    </SectionCard>
  )
}
