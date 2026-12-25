import { Plus, X } from 'lucide-react'
import Button from '../../components/Button'
import IconButton from '../../components/IconButton'
import { Textarea } from '../../components/Input'
import { useT } from '../../i18n'
import { STEP_ICONS } from './stepIcons'
import { withKey } from '../../lib/keyed'

const cellClass = 'h-10 w-full min-w-24 bg-transparent px-2 text-sm outline-none focus:bg-brand-50'
const without = (list, index) => list.filter((_, i) => i !== index)
const replaced = (list, index, value) => list.map((x, i) => (i === index ? value : x))

function TableStep({ step, onChange }) {
  const { t } = useT()
  const { columns, rows } = step
  const columnName = (i) => t('sop.table_column', { n: i + 1 })
  return (
    <div className="space-y-2">
      <div className="overflow-x-auto rounded-lg border border-border">
        <table className="w-full">
          <thead>
            <tr className="bg-slate-50">
              {columns.map((column, ci) => (
                <th key={ci} className="border-r border-border">
                  <div className="flex items-center">
                    <input
                      className={`${cellClass} font-semibold`} value={column} aria-label={columnName(ci)} placeholder={columnName(ci)}
                      onChange={(e) => onChange({ ...step, columns: replaced(columns, ci, e.target.value) })}
                    />
                    {columns.length > 1 && (
                      <IconButton icon={X} size={14} tone="danger" label={`${t('common.delete')} ${column || columnName(ci)}`}
                        onClick={() => onChange({ ...step, columns: without(columns, ci), rows: rows.map((r) => without(r, ci)) })} />
                    )}
                  </div>
                </th>
              ))}
              <th className="w-11" />
            </tr>
          </thead>
          <tbody>
            {rows.map((row, ri) => (
              <tr key={ri} className="border-t border-border">
                {row.map((cell, ci) => (
                  <td key={ci} className="border-r border-border">
                    <input
                      className={cellClass} value={cell} aria-label={`${columns[ci]} ${ri + 1}`}
                      onChange={(e) => onChange({ ...step, rows: replaced(rows, ri, replaced(row, ci, e.target.value)) })}
                    />
                  </td>
                ))}
                <td>
                  {rows.length > 1 && (
                    <IconButton icon={X} size={14} tone="danger" label={`${t('common.delete')} ${t('sop.table_row')} ${ri + 1}`}
                      onClick={() => onChange({ ...step, rows: without(rows, ri) })} />
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex gap-2">
        <Button size="sm" variant="ghost" onClick={() => onChange({ ...step, rows: [...rows, columns.map(() => '')] })}>
          <Plus size={14} /> {t('sop.table_row')}
        </Button>
        <Button size="sm" variant="ghost" onClick={() => onChange({ ...step, columns: [...columns, columnName(columns.length)], rows: rows.map((r) => [...r, '']) })}>
          <Plus size={14} /> {t('sop.table_col')}
        </Button>
      </div>
    </div>
  )
}

/** `steps`: [{ _key, type: 'text' | 'check' | 'table', content | columns + rows }] */
export default function StepsEditor({ steps, onChange }) {
  const { t } = useT()
  const newStep = (type) => withKey(type === 'table'
    ? { type, content: '', columns: [1, 2].map((n) => t('sop.table_column', { n })), rows: [['', ''], ['', '']] }
    : { type, content: '' })

  return (
    <fieldset className="space-y-2">
      <legend className="mb-1 text-sm font-medium text-slate-700">{t('sop.task_steps_label')}</legend>
      {steps.map((step, i) => {
        const Icon = STEP_ICONS[step.type] ?? STEP_ICONS.text
        const update = (next) => onChange(replaced(steps, i, next))
        return (
          <div key={step._key} className="flex items-start gap-2">
            <Icon size={16} className="mt-3.5 flex-shrink-0 text-muted" />
            <div className="min-w-0 flex-1">
              {step.type === 'table' ? <TableStep step={step} onChange={update} /> : (
                <Textarea rows={2} aria-label={`${t('sop.task_steps_label')} ${i + 1}`} placeholder={t('sop.step_ph')}
                  value={step.content} onChange={(e) => update({ ...step, content: e.target.value })} />
              )}
            </div>
            <IconButton icon={X} tone="danger" label={`${t('common.delete')} ${i + 1}`} onClick={() => onChange(without(steps, i))} />
          </div>
        )
      })}
      <div className="flex flex-wrap gap-2">
        {['text', 'check', 'table'].map((type) => (
          <Button key={type} size="sm" variant="secondary" onClick={() => onChange([...steps, newStep(type)])}>{t(`sop.add_step_${type}`)}</Button>
        ))}
      </div>
    </fieldset>
  )
}
