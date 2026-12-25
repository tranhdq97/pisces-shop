import { createContext, useContext, useEffect } from 'react'

export const PageTitleContext = createContext(() => {})

/** Title shown in the top bar and the browser tab. */
export function usePageTitle(title) {
  const setTitle = useContext(PageTitleContext)
  useEffect(() => {
    setTitle(title)
    document.title = `${title} · Pisces`
    return () => { document.title = 'Pisces' }
  }, [title, setTitle])
}
