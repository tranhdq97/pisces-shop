import { formatDateTime } from '../../lib/dates'
import { currency } from '../../lib/money'

/** Same dish at the same price on several orders becomes one printed line. */
export function mergeLines(orders) {
  const merged = new Map()
  for (const line of orders.flatMap((o) => o.details)) {
    const key = `${line.item_id}|${line.unit_price}`
    const row = merged.get(key) ?? { name: line.name, qty: 0, subtotal: 0 }
    row.qty += line.qty
    row.subtotal += Number(line.subtotal)
    merged.set(key, row)
  }
  return [...merged.values()]
}

const STYLE = `
  body{font-family:'Courier New',monospace;font-size:13px;width:300px;margin:12px;color:#000}
  h1{text-align:center;font-size:16px;margin:0 0 4px}
  .center{text-align:center;font-size:12px}
  .row{display:flex;gap:8px;margin:3px 0}
  .row>:first-child{flex:1;overflow-wrap:anywhere}
  .qty{width:28px;text-align:center}
  .rule{border-top:1px dashed #333;margin:8px 0}
  .bold{font-weight:bold}
`

/** Discounts on single orders and on the whole bill print as one line. Printed from a hidden frame. Text goes in through textContent, so names cannot inject markup. */
export function printBill({ tableName, orders, total, t }) {
  const frame = document.createElement('iframe')
  frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0'
  document.body.append(frame)
  const doc = frame.contentDocument

  const add = (parent, tag, className, text = '') => {
    const el = doc.createElement(tag)
    el.className = className
    el.textContent = text
    parent.append(el)
    return el
  }
  const row = (cells, className = '') => {
    const el = add(doc.body, 'div', `row ${className}`)
    cells.forEach((text, i) => add(el, 'span', cells.length === 3 && i === 1 ? 'qty' : '', text))
  }
  const rule = () => add(doc.body, 'div', 'rule')

  add(doc.head, 'style', '', STYLE)
  add(doc.body, 'h1', '', 'PISCES')
  add(doc.body, 'div', 'center', `${t('orders.table', { n: tableName })} | ${formatDateTime(new Date())}`)
  rule()
  row([t('tables.print_item'), t('tables.print_qty'), t('tables.print_amount')], 'bold')
  rule()

  const lines = mergeLines(orders)
  lines.forEach((l) => row([l.name, String(l.qty), currency(l.subtotal)]))
  rule()
  const gross = lines.reduce((sum, l) => sum + l.subtotal, 0)
  const off = gross - total
  if (off > 0) {
    row([t('orders.subtotal'), currency(gross)])
    row([t('orders.discount_line'), `−${currency(off)}`])
  }
  row([t('tables.bill_total'), currency(total)], 'bold')
  rule()
  add(doc.body, 'div', 'center', t('tables.print_thanks'))

  frame.contentWindow.addEventListener('afterprint', () => frame.remove())
  frame.contentWindow.focus()
  frame.contentWindow.print()
}
