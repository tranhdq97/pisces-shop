export function tableStatus(table) {
  if (!table.is_active) return 'closed'
  if (table.is_occupied) return 'occupied'
  if (table.needs_clearing) return 'needs_clearing'
  return 'free'
}
