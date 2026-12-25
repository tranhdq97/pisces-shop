import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { Globe, Sparkles } from 'lucide-react'
import { getAbout } from '../api/about'
import AppLogo from '../components/AppLogo'
import Spinner from '../components/Spinner'
import Contact from '../features/home/Contact'
import MediaStrip from '../features/home/MediaStrip'
import SectionCard from '../features/home/SectionCard'
import { LANG_OPTIONS, useT } from '../i18n'

export default function Home() {
  const { t, lang, setLang } = useT()
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['about-public'],
    queryFn: getAbout,
  })

  return (
    <div className="min-h-screen text-slate-800 relative overflow-x-hidden">
      {/* Warm atmospheric background */}
      <div
        className="pointer-events-none fixed inset-0 -z-10 bg-gradient-to-br from-amber-50 via-orange-50/40 to-cyan-50/50"
        aria-hidden
      />
      <div
        className="pointer-events-none fixed -top-32 right-0 h-[28rem] w-[28rem] -z-10 rounded-full bg-brand-400/25 blur-3xl"
        aria-hidden
      />
      <div
        className="pointer-events-none fixed bottom-0 -left-24 h-[22rem] w-[22rem] -z-10 rounded-full bg-orange-300/30 blur-3xl"
        aria-hidden
      />

      <header className="sticky top-0 z-20 border-b border-white/40 bg-white/70 backdrop-blur-xl shadow-sm shadow-slate-900/5">
        <div className="max-w-5xl mx-auto px-4 h-[4.25rem] flex items-center justify-between gap-4">
          <Link to="/" className="flex items-center gap-2.5 min-w-0 group">
            <div className="shrink-0 group-hover:scale-[1.03] transition-transform duration-200">
              <AppLogo size="md" />
            </div>
            <div className="min-w-0">
              <span className="font-bold text-slate-900 tracking-tight block truncate">Pisces</span>
              <span className="text-[11px] font-medium uppercase tracking-widest text-brand-600/90 hidden sm:block">
                {t('home.hero_kicker')}
              </span>
            </div>
          </Link>
          <div className="flex items-center gap-2 sm:gap-3">
            <div className="flex items-center gap-1.5">
              <Globe size={15} className="text-muted hidden sm:block" />
              <select
                value={lang}
                onChange={(e) => setLang(e.target.value)}
                className="text-xs text-slate-700 bg-white/90 border border-slate-200/90 rounded-lg px-2.5 py-2 outline-none focus:ring-2 focus:ring-brand-400/40 cursor-pointer max-w-[8rem] shadow-sm"
                aria-label={t('lang.label')}
              >
                {LANG_OPTIONS.map((o) => (
                  <option key={o.code} value={o.code}>{o.label}</option>
                ))}
              </select>
            </div>
            <Link
              to="/login"
              className="rounded-xl bg-gradient-to-r from-brand-600 to-brand-700 text-white text-sm font-semibold px-4 py-2.5 shadow-md shadow-brand-600/25 hover:from-brand-700 hover:to-brand-800 hover:shadow-lg transition-all duration-200 shrink-0"
            >
              {t('home.login')}
            </Link>
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 py-10 sm:py-14 space-y-10 sm:space-y-14">
        {isLoading && (
          <div className="flex justify-center py-24">
            <Spinner />
          </div>
        )}
        {isError && (
          <div className="rounded-2xl border border-red-200/80 bg-red-50/90 backdrop-blur px-4 py-4 text-sm text-red-800 flex flex-wrap items-center gap-3 shadow-lg">
            <span>{t('home.load_error')}</span>
            <button
              type="button"
              onClick={() => refetch()}
              className="font-semibold text-brand-700 hover:underline"
            >
              {t('common.retry')}
            </button>
          </div>
        )}
        {!isLoading && !isError && data && (
          <>
            {/* Hero */}
            <section
              className="public-landing-rise relative overflow-hidden rounded-3xl border border-amber-200/50 bg-gradient-to-br from-white via-amber-50/50 to-orange-50/40 px-6 py-12 sm:px-10 sm:py-16 shadow-2xl shadow-amber-900/10"
              style={{ animationDelay: '0ms' }}
            >
              <div className="absolute right-0 top-0 h-40 w-40 rounded-full bg-brand-400/20 blur-2xl" aria-hidden />
              <div className="absolute -left-8 bottom-0 h-32 w-32 rounded-full bg-rose-300/25 blur-2xl" aria-hidden />
              <div className="relative flex flex-col sm:flex-row sm:items-start gap-6">
                <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 text-white shadow-lg">
                  <Sparkles size={28} strokeWidth={1.75} />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs sm:text-sm font-bold uppercase tracking-[0.22em] text-orange-700/90 mb-3">
                    {t('home.hero_kicker')}
                  </p>
                  <h1 className="text-3xl sm:text-4xl md:text-[2.65rem] font-extrabold text-slate-900 tracking-tight leading-[1.12]">
                    {t('home.hero_title')}
                  </h1>
                  <p className="mt-5 text-base sm:text-lg text-slate-600 leading-relaxed max-w-2xl">
                    {t('home.hero_tagline')}
                  </p>
                </div>
              </div>
            </section>

            <SectionCard style={{ animationDelay: '70ms' }}>
              <div className="flex items-center gap-2 mb-4">
                <span className="h-1 w-8 rounded-full bg-gradient-to-r from-brand-500 to-amber-400" />
                <h2 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
                  {t('home.section_restaurant')}
                </h2>
              </div>
              <div className="prose prose-slate prose-lg max-w-none text-slate-700 whitespace-pre-wrap leading-relaxed">
                {(data.restaurant_intro || '').trim() || t('home.placeholder_restaurant')}
              </div>
            </SectionCard>

            <SectionCard style={{ animationDelay: '130ms' }}>
              <div className="flex items-center gap-2 mb-4">
                <span className="h-1 w-8 rounded-full bg-gradient-to-r from-orange-400 to-rose-400" />
                <h2 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
                  {t('home.section_workshop')}
                </h2>
              </div>
              <div className="prose prose-slate prose-lg max-w-none text-slate-700 whitespace-pre-wrap leading-relaxed">
                {(data.workshop_intro || '').trim() || t('home.placeholder_workshop')}
              </div>
            </SectionCard>

            <Contact data={data} />

            <MediaStrip
              title={t('home.section_photos')} subtitle={t('home.photos_strip_sub')} delay="250ms"
              items={data.media.filter((m) => m.media_type === 'image')}
            />
            <MediaStrip
              title={t('home.section_videos')} subtitle={t('home.videos_strip_sub')} delay="310ms"
              items={data.media.filter((m) => m.media_type === 'video')}
            />
          </>
        )}
      </main>

      <footer className="relative mt-4 border-t border-white/50 bg-gradient-to-r from-slate-900 via-slate-800 to-slate-900 text-slate-200">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-brand-600/20 via-transparent to-transparent pointer-events-none" aria-hidden />
        <div className="max-w-5xl mx-auto px-4 py-10 text-center relative">
          <p className="text-lg sm:text-xl font-semibold text-white tracking-tight">
            {t('home.footer_cta')}
          </p>
          <p className="mt-3 text-sm text-slate-400">
            Pisces · {t('login.subtitle')}
          </p>
        </div>
      </footer>
    </div>
  )
}
