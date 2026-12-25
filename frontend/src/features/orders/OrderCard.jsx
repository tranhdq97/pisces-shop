import { memo, useState } from 'react'
import { Banknote, CheckCircle2, Circle, Clock, Pencil, User } from 'lucide-react'
import Badge from '../../components/Badge'
import Button from '../../components/Button'
import { useAuth } from '../../hooks/useAuth'
import { useT } from '../../i18n'
import { formatDateTime, timeAgo } from '../../lib/dates'
import { currency } from '../../lib/money'
import Adjustments from './Adjustments'
import { canEditOrder, isOpenOrder, orderPriceTier, orderTitle } from './pricing'
import ServeModal from './ServeModal'
import TotalLine from './TotalLine'

function OrderLine({ line, inProgress, canServe, serving, onServe }) {
  const { t } = useT()
  const served = line.served_qty ?? 0
  const done = served >= line.qty
  const StateIcon = done ? CheckCircle2 : Circle
  return (
    <li className="flex items-start gap-2 py-0.5">
      {inProgress && (
        <StateIcon size={16} className={`mt-0.5 flex-shrink-0 ${done ? 'text-emerald-500' : 'text-slate-300'}`} />
      )}
      <div className={`min-w-0 flex-1 break-words ${inProgress && done ? 'text-muted line-through' : ''}`}>
        {line.qty}× {line.name}
        {served > 0 && !done && (
          <span className="ml-1.5 text-xs font-medium text-amber-700">
            ({t('orders.served_progress', { served, total: line.qty })})
          </span>
        )}
        <Adjustments list={line.ingredient_adjustments} />
      </div>
      {inProgress && done && line.served_by && <span className="text-xs text-muted">{line.served_by}</span>}
      {canServe && !done && (
        <Button size="sm" variant="secondary" disabled={serving} onClick={onServe}>{t('kitchen.serve_btn')}</Button>
      )}
      {!inProgress && <span className="tabular-nums text-muted">{currency(line.subtotal)}</span>}
    </li>
  )
}

/** `actions`: { setStatus, cancel, cancelPaid, remove, edit, pay, serve } — see pages/Orders. */
function OrderCard({ order, actions, busy }) {
  const { t } = useT()
  const { can, isSuperadmin } = useAuth()
  const [serving, setServing] = useState(null) // order line
  const canEdit = can('orders.edit')
  const isTakeaway = order.order_flow === 'takeaway'
  const inProgress = order.status === 'in_progress'

  const serveLine = (line) => {
    if (line.qty - (line.served_qty ?? 0) === 1) actions.serve(order, line, 1)
    else setServing(line)
  }

  return (
    <article className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4">
      <header className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="break-words font-semibold text-slate-800">{orderTitle(order, t)}</h3>
          <p className="mt-0.5 flex items-center gap-1 text-xs text-muted" title={formatDateTime(order.created_at)}>
            <Clock size={12} /> {isOpenOrder(order) ? timeAgo(order.created_at, t) : formatDateTime(order.created_at)}
          </p>
          {order.created_by_name && (
            <p className="mt-0.5 flex items-center gap-1 text-xs text-muted">
              <User size={12} /> {t('orders.created_by', { name: order.created_by_name })}
            </p>
          )}
        </div>
        <div className="flex flex-wrap justify-end gap-1">
          {orderPriceTier(order) === 'wholesale' && <Badge color="purple">{t('users.price_tier_wholesale')}</Badge>}
          <Badge variant="status" value={order.status}>{t(`orders.${order.status}`)}</Badge>
        </div>
      </header>

      <ul className="flex-1 text-sm text-slate-700">
        {order.details.map((line, i) => (
          <OrderLine
            key={i} line={line} inProgress={inProgress} canServe={canEdit && inProgress}
            serving={busy} onServe={() => serveLine(line)}
          />
        ))}
      </ul>

      {order.note && (
        <p className="whitespace-pre-wrap break-words rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
          {t('orders.note_label')} {order.note}
        </p>
      )}

      <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
        <TotalLine subtotal={Number(order.subtotal)} discount={Number(order.discount_amount)} total={Number(order.total)} />
        <div className="flex flex-wrap gap-2">
          {canEditOrder(order, { canEdit, isSuperadmin }) && (
            <Button size="sm" variant="secondary" onClick={() => actions.edit(order)}>
              <Pencil size={14} /> {t('common.edit')}
            </Button>
          )}
          {order.status === 'pending' && can('orders.start') && (
            <Button size="sm" disabled={busy} onClick={() => actions.setStatus(order, 'in_progress')}>{t('orders.start')}</Button>
          )}
          {inProgress && can('orders.edit', 'orders.start') && (
            <Button size="sm" variant="success" disabled={busy} onClick={() => actions.setStatus(order, 'delivered')}>
              {t(isTakeaway ? 'orders.complete_ready_btn' : 'orders.deliver_btn')}
            </Button>
          )}
          {isTakeaway && isOpenOrder(order) && can('tables.pay') && (
            <Button size="sm" onClick={() => actions.pay(order)}><Banknote size={14} /> {t('orders.pay_takeaway_btn')}</Button>
          )}
          {isOpenOrder(order) && canEdit && (
            <Button size="sm" variant="ghost" className="text-red-600" disabled={busy} onClick={() => actions.cancel(order)}>
              {t('orders.cancel_order_btn')}
            </Button>
          )}
          {order.status === 'completed' && isSuperadmin && (
            <Button size="sm" variant="ghost" className="text-red-600" onClick={() => actions.cancelPaid(order)}>
              {t('orders.cancel_completed_btn')}
            </Button>
          )}
          {/* Orders that took money stay on record. */}
          {order.status === 'cancelled' && canEdit && order.paid_at == null && (
            <Button size="sm" variant="ghost" className="text-red-600" disabled={busy} onClick={() => actions.remove(order)}>
              {t('orders.delete_btn')}
            </Button>
          )}
        </div>
      </footer>

      {serving && (
        <ServeModal
          name={serving.name}
          remaining={serving.qty - (serving.served_qty ?? 0)}
          onServe={(qty) => actions.serve(order, serving, qty)}
          onClose={() => setServing(null)}
        />
      )}
    </article>
  )
}

/** Memoised: the list polls, and unchanged orders keep their identity between polls. */
export default memo(OrderCard)
