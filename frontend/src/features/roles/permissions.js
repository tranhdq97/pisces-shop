/** Display order. Payment is its own group so it can be granted apart from editing orders. */
const GROUPS = [
  ['orders', ['orders.view', 'orders.edit', 'orders.start']],
  ['payment', ['tables.pay', 'cashier.view', 'cashier.manage']],
  ['tables', ['tables.view', 'tables.edit', 'tables.clear']],
  ['menu', ['menu.view', 'menu.edit']],
  ['recipe', ['recipe.view', 'recipe.edit']],
  ['inventory', ['inventory.view', 'inventory.edit']],
  ['sop', ['sop.view', 'sop.edit', 'sop.violation_review']],
  ['payroll', ['payroll.hours_submit', 'payroll.hours_approve', 'payroll.view', 'payroll.edit']],
  ['financials', ['financials.view', 'financials.edit']],
  ['dashboard', ['dashboard.view']],
  ['users', ['users.manage']],
  ['roles', ['roles.manage']],
]

/** [[group, permissions]]; permissions this list does not know yet end up in "other". */
export function groupPermissions(available) {
  const known = new Set(GROUPS.flatMap(([, permissions]) => permissions))
  return [
    ...GROUPS.map(([group, permissions]) => [group, permissions.filter((p) => available.includes(p))]),
    ['other', available.filter((p) => !known.has(p))],
  ].filter(([, permissions]) => permissions.length > 0)
}

export const samePermissions = (a, b) => a.length === b.length && a.every((p) => b.includes(p))
