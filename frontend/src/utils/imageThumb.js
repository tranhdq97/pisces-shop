/**
 * Shrink a user-picked photo into a tiny square thumbnail before upload.
 * Center-crops to a square, scales to `size` px, then lowers quality until the
 * result fits `maxBytes`. Prefers WebP; falls back to JPEG where WebP encoding
 * is unsupported (older Safari).
 */
const QUALITY_STEPS = [0.6, 0.5, 0.4, 0.3, 0.2]

async function decode(file) {
  if (typeof createImageBitmap === 'function') {
    try {
      return await createImageBitmap(file, { imageOrientation: 'from-image' })
    } catch {
      // fall through to <img> decoding (e.g. HEIC on some browsers)
    }
  }
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    return img
  } finally {
    URL.revokeObjectURL(url)
  }
}

function toBlob(canvas, type, quality) {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality))
}

export async function makeThumbnail(file, { size = 128, maxBytes = 12 * 1024 } = {}) {
  const src = await decode(file)
  const w = src.width
  const h = src.height
  const side = Math.min(w, h)
  const out = Math.min(size, side)

  const canvas = document.createElement('canvas')
  canvas.width = out
  canvas.height = out
  const ctx = canvas.getContext('2d')
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(src, (w - side) / 2, (h - side) / 2, side, side, 0, 0, out, out)
  if (typeof src.close === 'function') src.close()

  let type = 'image/webp'
  let blob = null
  for (const q of QUALITY_STEPS) {
    blob = await toBlob(canvas, type, q)
    if (blob && blob.type !== type) {
      type = 'image/jpeg'
      blob = await toBlob(canvas, type, q)
    }
    if (blob && blob.size <= maxBytes) break
  }
  if (!blob) throw new Error('thumbnail_failed')
  return blob
}
