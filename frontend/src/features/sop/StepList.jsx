import { Type } from 'lucide-react'
import { STEP_ICONS } from './stepIcons'

/** Read-only instructions of a task: text lines, check lines and small tables. */
export default function StepList({ steps }) {
  if (!steps?.length) return null
  return (
    <ol className="mt-2 space-y-1.5 text-sm text-slate-600">
      {steps.map((step, i) => {
        if (step.type === 'table') {
          return (
            <li key={i} className="overflow-x-auto">
              <table className="text-left text-xs">
                <thead>
                  <tr>{step.columns.map((c, ci) => <th key={ci} className="border border-border bg-slate-50 px-2 py-1 font-semibold">{c}</th>)}</tr>
                </thead>
                <tbody>
                  {step.rows.map((row, ri) => (
                    <tr key={ri}>{row.map((cell, ci) => <td key={ci} className="border border-border px-2 py-1">{cell}</td>)}</tr>
                  ))}
                </tbody>
              </table>
            </li>
          )
        }
        const Icon = STEP_ICONS[step.type] ?? Type
        return (
          <li key={i} className="flex items-start gap-2">
            <Icon size={14} className="mt-0.5 flex-shrink-0 text-slate-400" />
            <span className="min-w-0 whitespace-pre-wrap break-words">{step.content}</span>
          </li>
        )
      })}
    </ol>
  )
}
