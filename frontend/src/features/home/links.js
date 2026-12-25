export function youtubeEmbedUrl(raw) {
  try {
    const u = new URL(raw.trim())
    if (u.hostname.includes('youtube.com') && u.searchParams.get('v')) {
      return `https://www.youtube.com/embed/${u.searchParams.get('v')}`
    }
    if (u.hostname === 'youtu.be') {
      const id = u.pathname.replace(/^\//, '').split('/')[0]
      return id ? `https://www.youtube.com/embed/${id}` : null
    }
  } catch {
    /* ignore */
  }
  return null
}

function onlyDigits(s) {
  return String(s || '').replace(/\D/g, '')
}

export function telHref(phone) {
  const raw = phone?.trim()
  if (!raw) return null
  const compact = raw.replace(/[^\d+]/g, '')
  return compact ? `tel:${compact}` : null
}

export function zaloChatUrl(data) {
  const preferred = onlyDigits(data.social_zalo_phone || '')
  const fallback = onlyDigits(data.contact_phone || '')
  const d = preferred || fallback
  if (!d) return null
  let id = d
  if (id.startsWith('84')) {
    return `https://zalo.me/${id}`
  }
  if (id.startsWith('0')) {
    id = `84${id.slice(1)}`
  } else if (/^9\d{8}$/.test(id)) {
    id = `84${id}`
  }
  return `https://zalo.me/${id}`
}

export function facebookHref(raw) {
  const t = raw?.trim()
  if (!t) return null
  if (/^https?:\/\//i.test(t)) return t
  return `https://${t}`
}
