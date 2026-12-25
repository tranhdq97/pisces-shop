import { useState } from 'react'
import { ImageOff } from 'lucide-react'
import { useT } from '../../i18n'
import { youtubeEmbedUrl } from './links'

function isHostedCatalogFile(url) {
  return typeof url === 'string' && url.startsWith('/api/')
}

const FIT_MEDIA =
  'max-h-[min(65vh,32rem)] max-w-[min(90vw,28rem)] w-auto h-auto object-contain'

const mediaFrameClass =
  'rounded-2xl overflow-hidden bg-white shadow-lg shadow-slate-900/10 ring-1 ring-slate-200/80 transition duration-300 ease-out motion-safe:hover:shadow-2xl motion-safe:hover:shadow-brand-500/10 motion-safe:hover:-translate-y-1 motion-safe:hover:ring-brand-200/90'

function MediaCard({ item, t }) {
  const [imgBroken, setImgBroken] = useState(false)
  const hosted = isHostedCatalogFile(item.url)
  const embed = !hosted && item.media_type === 'video' ? youtubeEmbedUrl(item.url) : null
  const showPlaceholder = !item.url?.trim() || (item.media_type === 'image' && imgBroken)

  if (showPlaceholder && item.media_type === 'image') {
    return (
      <figure className={`${mediaFrameClass} w-max max-w-[min(90vw,28rem)] border border-dashed border-slate-200`}>
        <div className="min-h-[10rem] min-w-[12rem] flex flex-col items-center justify-center gap-2 text-muted px-4 py-8 bg-gradient-to-b from-slate-50 to-white">
          <ImageOff size={36} strokeWidth={1.25} />
          <span className="text-sm font-medium">{t('home.no_image')}</span>
        </div>
        {item.caption && (
          <figcaption className="text-sm text-slate-600 px-3 py-2.5 border-t border-slate-100 bg-white/90">
            {item.caption}
          </figcaption>
        )}
      </figure>
    )
  }

  if (item.media_type === 'video') {
    if (!item.url?.trim()) {
      return (
        <div
          className={`${mediaFrameClass} min-h-[10rem] min-w-[12rem] w-max max-w-[min(90vw,28rem)] flex flex-col items-center justify-center gap-2 text-muted px-4 border border-dashed border-slate-200 bg-gradient-to-b from-slate-50 to-white`}
        >
          <ImageOff size={36} strokeWidth={1.25} />
          <span className="text-sm font-medium">{t('home.no_image')}</span>
        </div>
      )
    }
    return (
      <figure className={`${mediaFrameClass} w-max max-w-full border border-slate-900/10`}>
        {hosted || !embed ? (
          <div className="flex items-center justify-center bg-gradient-to-b from-slate-900 to-black p-1.5">
            <video src={item.url} controls className={FIT_MEDIA} preload="metadata" />
          </div>
        ) : (
          <div className="w-[min(90vw,42rem)] aspect-video bg-black">
            <iframe
              title={item.caption || 'video'}
              src={embed}
              className="h-full w-full"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
            />
          </div>
        )}
        {item.caption && (
          <figcaption className="text-xs text-white/95 bg-black/85 px-3 py-2.5">{item.caption}</figcaption>
        )}
      </figure>
    )
  }

  return (
    <figure className={`${mediaFrameClass} w-max max-w-full border border-slate-200/90`}>
      <div className="flex items-center justify-center bg-gradient-to-br from-slate-100 to-white p-1.5">
        <img
          src={item.url}
          alt={item.caption || ''}
          loading="lazy"
          className={`${FIT_MEDIA} block`}
          onError={() => setImgBroken(true)}
        />
      </div>
      {item.caption && (
        <figcaption className="text-sm text-slate-600 px-3 py-2.5 border-t border-slate-100 bg-white/95">
          {item.caption}
        </figcaption>
      )}
    </figure>
  )
}

/** Sideways-scrolling photos or videos. Shows nothing until the shop has uploaded some. */
export default function MediaStrip({ title, subtitle, items, delay }) {
  const { t } = useT()
  if (items.length === 0) return null
  return (
    <section className="public-landing-rise space-y-3" style={{ animationDelay: delay }}>
      <div className="px-1">
        <h2 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">{title}</h2>
        <p className="text-sm text-slate-500 mt-1">{subtitle}</p>
      </div>
      <div className="rounded-2xl border border-white/60 bg-white/50 backdrop-blur-sm p-4 sm:p-5 shadow-inner shadow-slate-900/5">
        <div className="overflow-x-auto pb-2 scroll-smooth">
          <div className="flex w-max flex-nowrap items-center gap-5 sm:gap-6">
            {items.map((item) => <MediaCard key={item.id} item={item} t={t} />)}
          </div>
        </div>
      </div>
    </section>
  )
}
