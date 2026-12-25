import { useState } from 'react'
import { BarChart2 } from 'lucide-react'
import { Bar, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import CollapsibleSection from '../../components/CollapsibleSection'
import { useT } from '../../i18n'
import { AXIS, GRID, TOOLTIP_STYLE } from '../../lib/charts'
import { compactMoney, currency } from '../../lib/money'

const SERIES = [
  { key: 'revenue', label: 'fin.revenue', color: '#10b981' },
  { key: 'total_cost', label: 'fin.total_cost', color: '#f97316' },
  { key: 'net_profit', label: 'fin.net_profit', color: '#2563eb' },
]

/** `rows`: [{ name, revenue, total_cost, net_profit }]. Tap a legend entry to hide its series. */
export default function PnlChart({ title, rows, note }) {
  const { t, lang } = useT()
  const [asBars, setAsBars] = useState(false)
  const [hidden, setHidden] = useState([])
  const toggle = (key) => setHidden(hidden.includes(key) ? hidden.filter((k) => k !== key) : [...hidden, key])

  return (
    <CollapsibleSection
      title={title} icon={BarChart2}
      action={(
        <button type="button" onClick={() => setAsBars(!asBars)} className="min-h-11 px-2 text-sm font-medium text-brand-600">
          {t(asBars ? 'fin.show_lines' : 'fin.show_bars')}
        </button>
      )}
    >
      <div className="flex flex-wrap gap-x-4">
        {SERIES.map(({ key, label, color }) => (
          <button
            key={key} type="button" aria-pressed={!hidden.includes(key)} onClick={() => toggle(key)}
            className={`flex min-h-11 items-center gap-2 text-sm text-slate-600 ${hidden.includes(key) ? 'line-through opacity-50' : ''}`}
          >
            <span className="h-2.5 w-3.5 rounded-sm" style={{ backgroundColor: color }} />
            {t(label)}
          </button>
        ))}
      </div>
      <ResponsiveContainer width="100%" height={280}>
        <ComposedChart data={rows} margin={{ top: 5, right: 5, left: 0, bottom: 0 }}>
          <CartesianGrid {...GRID} />
          <XAxis dataKey="name" {...AXIS} />
          <YAxis {...AXIS} width={56} tickFormatter={(v) => compactMoney(v, lang)} />
          <Tooltip formatter={(v) => currency(v)} contentStyle={TOOLTIP_STYLE} />
          {SERIES.filter((s) => !hidden.includes(s.key)).map(({ key, label, color }) => (asBars
            ? <Bar key={key} dataKey={key} name={t(label)} fill={color} radius={[3, 3, 0, 0]} />
            : <Line key={key} type="monotone" dataKey={key} name={t(label)} stroke={color} strokeWidth={2} dot={false} />
          ))}
        </ComposedChart>
      </ResponsiveContainer>
      {note && <p className="text-xs text-muted">{note}</p>}
    </CollapsibleSection>
  )
}
