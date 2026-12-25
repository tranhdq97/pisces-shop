// Data table that scrolls sideways on small screens. Usage:
// <Table columns={[{ key: 'name', label: 'Name' }, { key: 'total', label: 'Total', align: 'right', render }]} rows={items} />
// Optional: `footer` { [columnKey]: node } for a totals row, `rowClass(row)`, `wrap: true` on a column with long text.

import { useT } from '../i18n'

const align = (col) => (col.align === 'right' ? 'text-right tabular-nums' : 'text-left')

export default function Table({ columns, rows, emptyText, footer, rowClass }) {
  const { t } = useT()
  return (
    <div className="overflow-x-auto rounded-xl border border-border bg-card">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-border bg-slate-50">
            {columns.map((col) => (
              <th
                key={col.key}
                scope="col"
                className={`whitespace-nowrap px-4 py-3 text-xs font-semibold uppercase tracking-wide text-muted ${align(col)}`}
              >
                {col.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td colSpan={columns.length} className="py-12 text-center text-muted">
                {emptyText ?? t('common.no_data')}
              </td>
            </tr>
          ) : (
            rows.map((row, i) => (
              <tr key={row.id ?? i} className={`border-b border-border last:border-0 hover:bg-slate-50 ${rowClass?.(row) ?? ''}`}>
                {columns.map((col) => (
                  <td
                    key={col.key}
                    className={`px-4 py-2.5 text-slate-700 ${col.wrap ? 'min-w-48 break-words' : 'whitespace-nowrap'} ${align(col)}`}
                  >
                    {col.render ? col.render(row) : row[col.key]}
                  </td>
                ))}
              </tr>
            ))
          )}
        </tbody>
        {footer && rows.length > 0 && (
          <tfoot>
            <tr className="border-t-2 border-border bg-slate-50">
              {columns.map((col) => (
                <td key={col.key} className={`whitespace-nowrap px-4 py-3 font-semibold text-slate-800 ${align(col)}`}>
                  {footer[col.key] ?? ''}
                </td>
              ))}
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  )
}
