import { useQuery } from '@tanstack/react-query'
import { getOrders } from '../../api/orders'
import { isOpenOrder } from './pricing'

const OPEN = ['pending', 'in_progress', 'delivered']

/** Every unpaid order on the table; the next bill collects all of them. */
export function useTableOrders(tableId) {
  const { data, isLoading } = useQuery({
    queryKey: ['table-orders', tableId],
    queryFn: () => getOrders({ table_id: tableId, order_flow: 'dine_in', status: OPEN, limit: 200 }),
    refetchOnMount: 'always',
    refetchInterval: 10_000,
  })
  return { orders: (data?.items ?? []).filter(isOpenOrder), isLoading }
}
