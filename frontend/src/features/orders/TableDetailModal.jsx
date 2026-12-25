import { useMutation, useQueryClient } from '@tanstack/react-query'
import { CheckCircle, Pencil, Plus, Receipt } from 'lucide-react'
import { clearTable } from '../../api/tables'
import Badge from '../../components/Badge'
import Button from '../../components/Button'
import Modal from '../../components/Modal'
import Spinner from '../../components/Spinner'
import { useAuth } from '../../hooks/useAuth'
import { useT } from '../../i18n'
import { currency } from '../../lib/money'
import OrderSummary from './OrderSummary'
import { canEditOrder, orderPriceTier } from './pricing'
import { tableStatus } from './tableStatus'
import { useTableOrders } from './useTableOrders'

export default function TableDetailModal({ table, shiftOpen, onNewOrder, onEditOrder, onBill, onClose }) {
  const { t } = useT()
  const { can, isSuperadmin } = useAuth()
  const qc = useQueryClient()
  const { orders, isLoading } = useTableOrders(table.id)
  const canEdit = can('orders.edit')

  const clearMut = useMutation({
    mutationFn: () => clearTable(table.id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['tables'] })
      onClose()
    },
  })

  return (
    <Modal open onClose={onClose} title={t('orders.table_detail_title', { name: table.name })}>
      <div className="space-y-4">
        <div className="flex flex-wrap gap-2">
          {canEdit && table.is_active && (
            <Button onClick={onNewOrder}><Plus size={16} /> {t('orders.new_order_at_table')}</Button>
          )}
          {orders.length > 0 && can('tables.pay') && (
            <Button variant={shiftOpen ? 'success' : 'secondary'} onClick={onBill}>
              <Receipt size={16} /> {t(shiftOpen ? 'tables.pay_btn' : 'tables.bill_preview_btn')}
            </Button>
          )}
          {tableStatus(table) === 'needs_clearing' && can('tables.clear') && (
            <Button variant="secondary" disabled={clearMut.isPending} onClick={() => clearMut.mutate()}>
              <CheckCircle size={16} /> {t(clearMut.isPending ? 'tables.clearing' : 'tables.clear_btn')}
            </Button>
          )}
        </div>

        {isLoading ? <Spinner /> : orders.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted">{t('tables.bill_no_orders')}</p>
        ) : (
          <>
            <p className="text-xs text-muted">{t('orders.table_orders_count', { n: orders.length })}</p>
            {orders.map((order, i) => (
              <OrderSummary
                key={order.id}
                order={order}
                index={i}
                badges={(
                  <span className="flex gap-1">
                    {orderPriceTier(order) === 'wholesale' && <Badge color="purple">{t('users.price_tier_wholesale')}</Badge>}
                    <Badge variant="status" value={order.status}>{t(`orders.${order.status}`)}</Badge>
                  </span>
                )}
                footer={(
                  <div className="flex items-center justify-between gap-2 border-t border-border px-3 py-2">
                    <span className="text-sm font-semibold tabular-nums">{currency(order.total)}</span>
                    {canEditOrder(order, { canEdit, isSuperadmin }) && (
                      <Button size="sm" variant="secondary" onClick={() => onEditOrder(order)}>
                        <Pencil size={14} /> {t('common.edit')}
                      </Button>
                    )}
                  </div>
                )}
              />
            ))}
          </>
        )}
      </div>
    </Modal>
  )
}
