/** Cache keys that any payroll change can affect (first part of the query key). */
const PAYROLL_KEYS = new Set([
  'work-entries', 'salary-breakdown', 'payroll-records', 'payroll-month-settings', 'payroll-staff', 'payroll-role-defaults',
])

export const invalidatePayroll = (qc) =>
  qc.invalidateQueries({ predicate: (query) => PAYROLL_KEYS.has(query.queryKey[0]) })

export const isWorked = (entry) => entry.entry_type === 'regular' || entry.entry_type === 'overtime'

export const formatHours = (n) => (n == null ? '—' : `${Number(n)}h`)

const ROLES = ['waiter', 'kitchen', 'manager', 'admin']
/** Built-in roles are translated; custom roles show the name the shop gave them. */
export const roleLabel = (role, t) => (ROLES.includes(role) ? t(`payroll.role_${role}`) : role)

/** Number for the API, or null when the field was left empty. */
export const numberOrNull = (value) => (value === '' || value == null ? null : Number(value))

/** First and last day of a month as day strings. */
export function monthRange({ year, month }) {
  const prefix = `${year}-${String(month).padStart(2, '0')}`
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate()
  return { from: `${prefix}-01`, to: `${prefix}-${last}` }
}

/** Today when it falls in the month on screen, otherwise the month's first day. */
export function defaultDay(period, today) {
  const { from, to } = monthRange(period)
  return today >= from && today <= to ? today : from
}
