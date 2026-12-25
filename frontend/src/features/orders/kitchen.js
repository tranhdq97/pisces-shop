/** Dish to cook first: the quickest unserved one, else an easy one, else the first. */
export function priorityLine(lines) {
  const waiting = lines.filter((l) => (l.served_qty ?? 0) < l.qty)
  const timed = waiting.filter((l) => l.prep_minutes != null)
  if (timed.length > 0) return timed.reduce((a, b) => (b.prep_minutes < a.prep_minutes ? b : a))
  return waiting.find((l) => l.prep_complexity === 'easy') ?? waiting[0] ?? null
}
