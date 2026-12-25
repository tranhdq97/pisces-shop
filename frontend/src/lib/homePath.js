/** First page a user may open; also where they land after signing in or hitting a forbidden page. */
export function homePath(user) {
  const has = (p) => user?.permissions?.includes(p)
  if (has('dashboard.view')) return '/'
  if (has('orders.view') || has('tables.view')) return '/orders'
  if (has('orders.start')) return '/kitchen'
  return '/sop'
}
