import { useState } from 'react'
import { BarChart2 } from 'lucide-react'
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import CollapsibleSection from '../../components/CollapsibleSection'
import Tabs from '../../components/Tabs'
import { useT } from '../../i18n'
import { AXIS, GRID, TOOLTIP_STYLE } from '../../lib/charts'
import { compactMoney, currency } from '../../lib/money'

const MARGIN = { top: 4, right: 8, left: 0, bottom: 0 }

export default function TrendCharts({ daily, byWeekday, byHour }) {
  const { t, lang } = useT()
  const [tab, setTab] = useState('daily')
  const moneyAxis = <YAxis {...AXIS} width={56} tickFormatter={(v) => compactMoney(v, lang)} />
  const moneyTip = <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(v) => [currency(v), t('dash.revenue')]} />

  const charts = {
    daily: (
      <LineChart data={daily} margin={MARGIN}>
        <CartesianGrid {...GRID} /><XAxis dataKey="label" {...AXIS} />{moneyAxis}{moneyTip}
        <Line type="monotone" dataKey="revenue" stroke="#2563eb" strokeWidth={2} dot={daily.length <= 31} />
      </LineChart>
    ),
    weekday: (
      <BarChart data={byWeekday} margin={MARGIN}>
        <CartesianGrid {...GRID} /><XAxis dataKey="label" {...AXIS} />{moneyAxis}{moneyTip}
        <Bar dataKey="revenue" fill="#8b5cf6" radius={[4, 4, 0, 0]} maxBarSize={40} />
      </BarChart>
    ),
    hour: (
      <BarChart data={byHour} margin={MARGIN}>
        <CartesianGrid {...GRID} /><XAxis dataKey="label" {...AXIS} interval={2} />
        <YAxis {...AXIS} width={56} allowDecimals={false} />
        <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(v) => [v, t('dash.total_orders')]} />
        <Bar dataKey="count" fill="#2563eb" radius={[4, 4, 0, 0]} maxBarSize={32} />
      </BarChart>
    ),
  }

  return (
    <CollapsibleSection title={t('dash.section_charts')} icon={BarChart2}>
      <Tabs
        label={t('dash.section_charts')} value={tab} onChange={setTab}
        tabs={[
          { id: 'daily', label: t('dash.daily_revenue') },
          { id: 'weekday', label: t('dash.dow_revenue') },
          { id: 'hour', label: t('dash.orders_by_hour') },
        ]}
      />
      {tab === 'daily' && daily.length < 2 ? (
        <p className="py-8 text-center text-sm text-muted">{t('dash.daily_need_range')}</p>
      ) : (
        <ResponsiveContainer width="100%" height={220}>{charts[tab]}</ResponsiveContainer>
      )}
    </CollapsibleSection>
  )
}
