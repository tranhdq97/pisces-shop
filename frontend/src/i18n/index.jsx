import { createContext, useCallback, useContext, useEffect, useState } from 'react'

/** Only the language in use is downloaded. */
const LOADERS = {
  vi: () => import('./locales/vi'),
  en: () => import('./locales/en'),
}

export const LANG_OPTIONS = [
  { code: 'vi', label: 'Tiếng Việt' },
  { code: 'en', label: 'English' },
]

const I18nContext = createContext(null)

function savedLang() {
  try {
    const lang = localStorage.getItem('lang')
    return LOADERS[lang] ? lang : 'vi'
  } catch {
    return 'vi'
  }
}

export function I18nProvider({ children }) {
  const [current, setCurrent] = useState(null) // { lang, messages }

  const setLang = useCallback((lang) => {
    if (!LOADERS[lang]) return
    try { localStorage.setItem('lang', lang) } catch { /* storage blocked */ }
    LOADERS[lang]().then((m) => {
      document.documentElement.lang = lang
      setCurrent({ lang, messages: m.default })
    })
  }, [])

  useEffect(() => { setLang(savedLang()) }, [setLang])

  /** t('key', { foo: 'bar' }) replaces {foo} in the string. An unknown key comes back unchanged. */
  const t = useCallback((key, vars) => {
    const text = current?.messages[key] ?? key
    if (!vars) return text
    return text.replace(/\{(\w+)\}/g, (match, name) => (name in vars ? String(vars[name]) : match))
  }, [current])

  if (!current) return null
  return (
    <I18nContext.Provider value={{ lang: current.lang, setLang, t }}>
      {children}
    </I18nContext.Provider>
  )
}

export function useT() {
  const ctx = useContext(I18nContext)
  if (!ctx) throw new Error('useT must be used inside I18nProvider')
  return ctx
}
