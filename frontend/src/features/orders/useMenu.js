import { useQuery } from '@tanstack/react-query'
import { getCurrentShift } from '../../api/cashier'
import { getCategories, getItems } from '../../api/menu'

/** Dishes on sale, with how many portions the stock allows. */
export function useMenu({ enabled = true } = {}) {
  const { data: categories = [] } = useQuery({ queryKey: ['categories'], queryFn: getCategories, enabled })
  const { data: items = [], isLoading } = useQuery({
    queryKey: ['items', 'available'], queryFn: () => getItems(true), enabled,
    // Stock moves with every order, so never trust a cached limit.
    refetchOnMount: 'always',
  })
  return { categories, items, isLoading }
}

export function useOpenShift({ enabled = true } = {}) {
  const { data, isLoading } = useQuery({
    queryKey: ['cashier-shift'], queryFn: getCurrentShift, enabled, refetchInterval: 30_000,
  })
  return { shiftOpen: Boolean(data), isLoading }
}
