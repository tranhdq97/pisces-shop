import { lazy, Suspense } from 'react'
import { BrowserRouter, Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom'
import { QueryClientProvider } from '@tanstack/react-query'
import { AuthProvider, useAuth } from './hooks/useAuth'
import { I18nProvider, useT } from './i18n'
import { queryClient } from './lib/queryClient'
import { homePath } from './lib/homePath'
import ConfirmProvider from './components/ConfirmProvider'
import ErrorBoundary from './components/ErrorBoundary'
import Layout from './components/Layout'
import Notice from './components/Notice'
import Spinner from './components/Spinner'
import Toaster from './components/Toaster'

const AboutAdmin = lazy(() => import('./pages/AboutAdmin'))
const Cashier = lazy(() => import('./pages/Cashier'))
const Dashboard = lazy(() => import('./pages/Dashboard'))
const Financials = lazy(() => import('./pages/Financials'))
const ForgotPassword = lazy(() => import('./pages/ForgotPassword'))
const Home = lazy(() => import('./pages/Home'))
const Inventory = lazy(() => import('./pages/Inventory'))
const Kitchen = lazy(() => import('./pages/Kitchen'))
const Login = lazy(() => import('./pages/Login'))
const Menu = lazy(() => import('./pages/Menu'))
const Orders = lazy(() => import('./pages/Orders'))
const Payroll = lazy(() => import('./pages/Payroll'))
const Recipes = lazy(() => import('./pages/Recipes'))
const Register = lazy(() => import('./pages/Register'))
const Roles = lazy(() => import('./pages/Roles'))
const SOP = lazy(() => import('./pages/SOP'))
const Suppliers = lazy(() => import('./pages/Suppliers'))
const Users = lazy(() => import('./pages/Users'))

/** Staff pages: [path, page, permissions (any one is enough)]. */
const STAFF_PAGES = [
  ['/menu', Menu, ['menu.view']],
  ['/orders', Orders, ['orders.view', 'tables.view']],
  ['/cashier', Cashier, ['cashier.view']],
  ['/inventory', Inventory, ['inventory.view']],
  ['/suppliers', Suppliers, ['inventory.view']],
  ['/kitchen', Kitchen, ['orders.start']],
  ['/recipes', Recipes, ['recipe.view']],
  ['/payroll', Payroll, ['payroll.hours_submit']],
  ['/financials', Financials, ['financials.view']],
  ['/sop', SOP, ['sop.view']],
  ['/users', Users, ['users.manage']],
  ['/roles', Roles, ['roles.manage']],
]

const FullPageSpinner = () => (
  <div className="flex h-screen items-center justify-center"><Spinner /></div>
)

/** Sidebar and top bar stay mounted while pages load or change. */
function StaffArea() {
  const { user, loading } = useAuth()
  if (loading) return <FullPageSpinner />
  if (!user) return <Navigate to="/login" replace />
  return (
    <Layout>
      <ErrorBoundary>
        <Suspense fallback={<Spinner />}><Outlet /></Suspense>
      </ErrorBoundary>
    </Layout>
  )
}

function Guard({ anyOf, superadmin, children }) {
  const { user, can, isSuperadmin } = useAuth()
  const { t } = useT()
  const { pathname } = useLocation()
  const home = homePath(user)
  if (superadmin ? isSuperadmin : can(...anyOf)) return children
  // A role without any permission has nowhere to go; redirecting would loop forever.
  if (pathname === home) return <Notice tone="warning">{t('errors.no_pages')}</Notice>
  return <Navigate to={home} replace />
}

/** Guests see the public landing page at "/"; staff get the dashboard or their first allowed page. */
function Root() {
  const { user, loading } = useAuth()
  if (loading) return <FullPageSpinner />
  if (!user) return <Home />
  return <StaffArea />
}

export default function App() {
  return (
    <I18nProvider>
      <QueryClientProvider client={queryClient}>
        <BrowserRouter>
          <AuthProvider>
            <ConfirmProvider>
              <ErrorBoundary>
                <Suspense fallback={<FullPageSpinner />}>
                  <Routes>
                    <Route path="/login" element={<Login />} />
                    <Route path="/register" element={<Register />} />
                    <Route path="/forgot-password" element={<ForgotPassword />} />

                    <Route path="/" element={<Root />}>
                      <Route index element={<Guard anyOf={['dashboard.view']}><Dashboard /></Guard>} />
                    </Route>

                    <Route element={<StaffArea />}>
                      {STAFF_PAGES.map(([path, Page, anyOf]) => (
                        <Route key={path} path={path} element={<Guard anyOf={anyOf}><Page /></Guard>} />
                      ))}
                      <Route path="/about" element={<Guard superadmin><AboutAdmin /></Guard>} />
                    </Route>

                    {/* Old bookmarks */}
                    <Route path="/tables" element={<Navigate to="/orders?mode=dine_in" replace />} />
                    <Route path="/sop/editor" element={<Navigate to="/sop?tab=editor" replace />} />
                    <Route path="*" element={<Navigate to="/" replace />} />
                  </Routes>
                </Suspense>
              </ErrorBoundary>
            </ConfirmProvider>
          </AuthProvider>
        </BrowserRouter>
        <Toaster />
      </QueryClientProvider>
    </I18nProvider>
  )
}
