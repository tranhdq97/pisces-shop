import { ImageOff } from 'lucide-react'

/** Small square product thumbnail; shows a neutral placeholder when there is no image. */
export default function ItemThumb({ src, alt = '', size = 40, className = '' }) {
  const style = { width: size, height: size }
  if (!src) {
    return (
      <div
        style={style}
        className={`flex-shrink-0 rounded-lg bg-slate-100 text-slate-300 flex items-center justify-center ${className}`}
        aria-hidden
      >
        <ImageOff size={Math.round(size * 0.45)} />
      </div>
    )
  }
  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      decoding="async"
      style={style}
      className={`flex-shrink-0 rounded-lg object-cover bg-slate-100 ${className}`}
    />
  )
}
