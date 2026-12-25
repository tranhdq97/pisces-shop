// Staff shell: sidebar + top bar + page. Mounted once; pages set their own title with usePageTitle.
import { useCallback, useState } from 'react'
import { LogOut, Menu } from 'lucide-react'
import { useAuth } from '../hooks/useAuth'
import { PageTitleContext } from '../hooks/usePageTitle'
import { useT } from '../i18n'
import IconButton from './IconButton'
import Sidebar from './Sidebar'

export default function Layout({ children }) {
  const { t } = useT()
  const { logout } = useAuth()
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [title, setTitle] = useState('')
  const closeSidebar = useCallback(() => setSidebarOpen(false), [])

  return (
    <PageTitleContext.Provider value={setTitle}>
      <div className="flex h-dvh overflow-hidden bg-surface">
        <Sidebar open={sidebarOpen} onClose={closeSidebar} />

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="flex h-16 shrink-0 items-center justify-between border-b border-border bg-card px-2 sm:px-6">
            <div className="flex min-w-0 items-center gap-1">
              <IconButton
                icon={Menu}
                size={20}
                label={t('common.menu')}
                onClick={() => setSidebarOpen(true)}
                className="lg:hidden"
              />
              <h1 className="truncate text-base font-semibold text-slate-800">{title}</h1>
            </div>
            <button
              type="button"
              onClick={logout}
              aria-label={t('common.sign_out')}
              className="flex min-h-11 items-center gap-2 rounded-lg px-3 text-sm text-muted transition-colors hover:bg-slate-100"
            >
              <LogOut size={16} />
              <span className="hidden sm:inline">{t('common.sign_out')}</span>
            </button>
          </header>

          <main className="flex-1 overflow-y-auto p-4 sm:p-6">{children}</main>
        </div>
      </div>
    </PageTitleContext.Provider>
  )
}
