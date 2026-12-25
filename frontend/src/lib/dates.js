/**
 * Business dates follow the shop's timezone (same as SHOP_TIMEZONE on the server), whatever
 * the device is set to. A "day" is always an ISO string such as '2026-12-24'.
 */
export const SHOP_TZ = 'Asia/Ho_Chi_Minh'

const DAY = new Intl.DateTimeFormat('en-CA', {
  timeZone: SHOP_TZ, year: 'numeric', month: '2-digit', day: '2-digit',
})
const DATE_TIME = new Intl.DateTimeFormat('vi-VN', {
  timeZone: SHOP_TZ, day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
})
const TIME = new Intl.DateTimeFormat('vi-VN', { timeZone: SHOP_TZ, hour: '2-digit', minute: '2-digit' })

/** Shop-local day of an instant (Date or ISO timestamp). */
export const shopDay = (instant = new Date()) => DAY.format(new Date(instant))

export const shopToday = () => shopDay()

/** Calendar arithmetic on a day string; independent of any timezone. */
export function addDays(day, n) {
  const d = new Date(`${day}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

export function startOfWeek(day) {
  const weekday = new Date(`${day}T00:00:00Z`).getUTCDay() // 0 = Sunday
  return addDays(day, -((weekday + 6) % 7))
}

export const startOfMonth = (day) => `${day.slice(0, 7)}-01`
export const startOfYear = (day) => `${day.slice(0, 4)}-01-01`

/** { year, month } of the current shop-local month. */
export function shopMonth() {
  const [year, month] = shopToday().split('-').map(Number)
  return { year, month }
}

export const formatDateTime = (iso) => (iso ? DATE_TIME.format(new Date(iso)) : '—')
export const formatTime = (iso) => (iso ? TIME.format(new Date(iso)) : '—')

/** Long heading for a day string, e.g. "thứ Năm, 24 tháng 12, 2026". */
export const formatDayHeading = (day, lang = 'vi') =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString(locale(lang), {
    timeZone: 'UTC', weekday: 'long', year: 'numeric', month: 'long', day: 'numeric',
  })

export function timeAgo(iso, t) {
  const mins = Math.floor((Date.now() - new Date(iso)) / 60_000)
  if (mins < 1) return t('orders.just_now')
  if (mins < 60) return t('orders.mins_ago', { n: mins })
  if (mins < 24 * 60) return t('orders.hours_ago', { n: Math.floor(mins / 60) })
  return t('orders.days_ago', { n: Math.floor(mins / (24 * 60)) })
}

/** { year, month } moved by `n` months. */
export function addMonths({ year, month }, n) {
  const index = year * 12 + (month - 1) + n
  return { year: Math.floor(index / 12), month: (index % 12) + 1 }
}

const locale = (lang) => (lang === 'en' ? 'en-GB' : 'vi-VN')

export const formatMonth = ({ year, month }, lang = 'vi', style = 'long') =>
  new Date(Date.UTC(year, month - 1, 1)).toLocaleDateString(locale(lang), {
    timeZone: 'UTC', month: style, ...(style === 'long' && { year: 'numeric' }),
  })

/** A day string as "24/12/2026". */
export const formatDay = (day) => (day ? day.slice(0, 10).split('-').reverse().join('/') : '—')
