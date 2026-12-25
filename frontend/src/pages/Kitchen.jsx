import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ChefHat, CheckCircle2, Circle, Clock, RefreshCw } from 'lucide-react'
import { getOrders, updateStatus } from '../api/orders'
import Button from '../components/Button'
import Spinner from '../components/Spinner'
import Adjustments from '../features/orders/Adjustments'
import { priorityLine } from '../features/orders/kitchen'
import { orderTitle } from '../features/orders/pricing'
import { usePageTitle } from '../hooks/usePageTitle'
import { useT } from '../i18n'
import { timeAgo } from '../lib/dates'
import { invalidateSales } from '../lib/invalidate'

const SECTIONS = [
  { status: 'in_progress', title: 'kitchen.in_progress_section', heading: 'text-orange-700', card: 'border-orange-300 bg-orange-50' },
  { status: 'pending', title: 'kitchen.pending_section', heading: 'text-yellow-800', card: 'border-yellow-300 bg-yellow-50' },
]

function TicketLine({ line, priority }) {
  const { t } = useT()
  const served = line.served_qty ?? 0
  const done = served >= line.qty
  const StateIcon = done ? CheckCircle2 : Circle
  return (
    <li className={`flex items-start gap-2 rounded-lg px-2 py-1.5 ${priority ? 'bg-white ring-1 ring-amber-400' : ''}`}>
      <StateIcon size={18} className={`mt-0.5 flex-shrink-0 ${done ? 'text-emerald-600' : 'text-slate-400'}`} />
      <div className={`min-w-0 flex-1 break-words text-base ${done ? 'text-muted line-through' : 'font-semibold text-slate-900'}`}>
        {line.qty}× {line.name}
        {line.prep_minutes != null && (
          <span className="ml-1.5 text-sm font-normal text-muted">{t('kitchen.minutes', { n: line.prep_minutes })}</span>
        )}
        <Adjustments list={line.ingredient_adjustments} className="text-sm font-medium" />
      </div>
      {!done && served > 0 && (
        <span className="text-sm text-muted">{t('kitchen.items_progress', { served, total: line.qty })}</span>
      )}
      {priority && <span className="whitespace-nowrap text-xs font-bold text-amber-700">{t('kitchen.priority_badge')}</span>}
    </li>
  )
}

function Ticket({ order, cardClass, busy, onNext }) {
  const { t } = useT()
  const started = order.status === 'in_progress'
  const priority = started ? priorityLine(order.details) : null
  return (
    <article className={`flex flex-col gap-3 rounded-xl border-2 p-4 ${cardClass}`}>
      <header className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="break-words text-xl font-bold text-slate-900">{orderTitle(order, t)}</h3>
          <p className="text-xs text-slate-600">{t('kitchen.order_id', { id: order.id.slice(0, 8) })}</p>
        </div>
        <span className="flex items-center gap-1 whitespace-nowrap rounded-full bg-white px-2.5 py-1 text-sm font-semibold text-slate-700">
          <Clock size={14} /> {timeAgo(order.created_at, t)}
        </span>
      </header>
      <ul className="flex-1 space-y-1">
        {order.details.map((line, i) => <TicketLine key={i} line={line} priority={line === priority} />)}
      </ul>
      {order.note && (
        <p className="whitespace-pre-wrap break-words rounded-lg border border-amber-300 bg-white px-3 py-2 text-sm font-medium text-amber-900">
          {t('orders.note_label')} {order.note}
        </p>
      )}
      <Button size="lg" variant={started ? 'success' : 'primary'} className="w-full justify-center" onClick={onNext} disabled={busy}>
        {t(started ? 'kitchen.done_btn' : 'kitchen.start_btn')}
      </Button>
    </article>
  )
}

export default function Kitchen() {
  const { t } = useT()
  usePageTitle(t('kitchen.title'))
  const qc = useQueryClient()

  // No date filter: an order placed before midnight still has to be cooked.
  const { data, isLoading } = useQuery({
    queryKey: ['orders', 'kitchen'],
    queryFn: () => getOrders({ status: ['pending', 'in_progress'], limit: 200 }),
    refetchInterval: 10_000,
    refetchOnMount: 'always',
  })
  const nextMut = useMutation({
    mutationFn: (order) => updateStatus(order.id, order.status === 'pending' ? 'in_progress' : 'delivered'),
    onSettled: () => invalidateSales(qc),
  })

  if (isLoading) return <Spinner />
  // The API lists newest first; the kitchen works through the oldest first.
  const orders = [...(data?.items ?? [])].reverse()

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between text-sm">
        <p className="flex items-center gap-1.5 text-muted"><RefreshCw size={14} /> {t('kitchen.auto_refresh')}</p>
        {orders.length > 0 && <p className="font-semibold text-slate-700">{t('tables.n_orders', { n: orders.length })}</p>}
      </div>

      {orders.length === 0 && (
        <div className="flex flex-col items-center gap-3 py-20 text-muted">
          <ChefHat size={40} className="text-slate-300" />
          <p className="text-sm">{t('kitchen.empty')}</p>
        </div>
      )}

      {SECTIONS.map(({ status, title, heading, card }) => {
        const list = orders.filter((o) => o.status === status)
        if (list.length === 0) return null
        return (
          <section key={status}>
            <h2 className={`mb-3 text-sm font-bold uppercase tracking-wide ${heading}`}>{t(title)} ({list.length})</h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {list.map((order) => (
                <Ticket
                  key={order.id} order={order} cardClass={card}
                  busy={nextMut.isPending && nextMut.variables.id === order.id}
                  onNext={() => nextMut.mutate(order)}
                />
              ))}
            </div>
          </section>
        )
      })}
    </div>
  )
}
