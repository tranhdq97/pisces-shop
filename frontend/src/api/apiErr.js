/** Codes whose server message carries details (which dish, how much is missing) worth showing as is. */
const DETAILED = new Set(['insufficient_ingredients_for_order'])

/**
 * User-facing message for an Axios error. The backend answers `{ error, code }`:
 * translate the code, fall back to the server's own text, then to a generic message.
 */
export const apiErr = (e, t) => {
  if (!e?.response) return t(e?.isAxiosError ? 'errors.network' : 'errors.unknown')
  const { status, data } = e.response
  const { code, error } = data ?? {}
  if (code) {
    if (error && DETAILED.has(code)) return error
    const key = `errors.${code}`
    const text = t(key)
    if (text !== key) return text
  }
  if (status === 422) return t('errors.validation_error')
  if (status >= 500 || typeof error !== 'string') return t('errors.unknown')
  return error
}
