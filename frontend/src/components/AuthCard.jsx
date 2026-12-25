import AppLogo from './AppLogo'

/** Centered card shared by sign-in, registration and password reset. `footer` holds the links below it. */
export default function AuthCard({ subtitle, footer, children }) {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-surface p-4">
      <div className="w-full max-w-sm">
        <div className="mb-8 text-center">
          <div className="mb-4 flex justify-center"><AppLogo size="lg" /></div>
          <h1 className="text-2xl font-bold text-slate-800">Pisces</h1>
          <p className="mt-1 text-sm text-muted">{subtitle}</p>
        </div>
        <div className="rounded-2xl border border-border bg-card p-6 shadow-sm">{children}</div>
        <div className="mt-3 flex flex-col items-center text-sm text-muted">{footer}</div>
      </div>
    </main>
  )
}
