import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Download } from 'lucide-react'
import { getSalaryBreakdown } from '../../api/payroll'
import Button from '../../components/Button'
import Spinner from '../../components/Spinner'
import Table from '../../components/Table'
import { useAuth } from '../../hooks/useAuth'
import { useT } from '../../i18n'
import { currency } from '../../lib/money'
import { exportCsv } from '../../utils/exportCsv'
import { StatusBadge } from './badges'
import BreakdownModal from './BreakdownModal'
import MonthSettings from './MonthSettings'
import { formatHours, roleLabel } from './payroll'

const sum = (rows, pick) => rows.reduce((total, row) => total + pick(row), 0)
const adjustment = (b) => b.bonus_total - b.deduction_total

/** Whole roster with `payroll.view`; otherwise the API returns only the reader's own row. */
export default function SalaryTab({ period }) {
  const { t } = useT()
  const { can } = useAuth()
  const canEdit = can('payroll.edit')
  const [openId, setOpenId] = useState(null)
  const { data: rows = [], isLoading } = useQuery({
    queryKey: ['salary-breakdown', period.year, period.month],
    queryFn: () => getSalaryBreakdown(period.year, period.month),
  })
  const open = rows.find((b) => b.user_id === openId)

  const runExport = () => exportCsv(`payroll-${period.year}-${String(period.month).padStart(2, '0')}.csv`, rows, [
    { key: 'user_name', label: t('payroll.col_staff') },
    { key: 'regular_pay', label: t('payroll.col_regular') },
    { key: 'ot_pay', label: t('payroll.col_ot') },
    { key: 'bonus_total', label: t('payroll.adj_bonus') },
    { key: 'deduction_total', label: t('payroll.adj_deduction') },
    { key: 'net', label: t('payroll.col_net') },
  ])

  return (
    <div className="space-y-4">
      <MonthSettings period={period} canEdit={canEdit} />
      {can('payroll.view') && rows.length > 0 && (
        <div className="flex justify-end">
          <Button variant="secondary" onClick={runExport}><Download size={16} /> {t('common.export')}</Button>
        </div>
      )}
      {isLoading ? <Spinner /> : (
        <Table
          rows={rows.map((b) => ({ ...b, id: b.user_id }))} emptyText={t('payroll.no_breakdown')}
          columns={[
            {
              key: 'staff', label: t('payroll.col_staff'),
              render: (b) => (
                <>
                  <p className="font-medium">{b.user_name}</p>
                  <p className="text-xs text-muted">{roleLabel(b.user_role, t)}</p>
                </>
              ),
            },
            {
              key: 'regular', label: t('payroll.col_regular'), align: 'right',
              render: (b) => (
                <>
                  {currency(b.regular_pay)}
                  {b.hourly_rate && b.regular_hours > 0 && <p className="text-xs text-muted">{formatHours(b.regular_hours)}</p>}
                </>
              ),
            },
            {
              key: 'ot', label: t('payroll.col_ot'), align: 'right',
              render: (b) => (b.ot_lines.length === 0 ? '—' : (
                <>
                  {currency(b.ot_pay)}
                  <p className="text-xs text-muted">{b.ot_lines.map((l) => `×${l.multiplier} ${formatHours(l.hours)}`).join(', ')}</p>
                </>
              )),
            },
            {
              key: 'adj', label: t('payroll.col_adj'), align: 'right',
              render: (b) => (adjustment(b) === 0 ? '—' : (
                <span className={adjustment(b) > 0 ? 'text-emerald-700' : 'text-red-600'}>{adjustment(b) > 0 ? '+' : ''}{currency(adjustment(b))}</span>
              )),
            },
            { key: 'net', label: t('payroll.col_net'), align: 'right', render: (b) => <span className="font-semibold">{currency(b.net)}</span> },
            { key: 'status', label: t('payroll.col_status'), render: (b) => <StatusBadge status={b.payroll_status} /> },
            {
              key: 'actions', label: '', align: 'right',
              render: (b) => <Button size="sm" variant="secondary" onClick={() => setOpenId(b.user_id)}>{t('payroll.detail_btn')}</Button>,
            },
          ]}
          footer={rows.length > 1 ? {
            staff: t('common.total'),
            regular: currency(sum(rows, (b) => b.regular_pay)),
            ot: currency(sum(rows, (b) => b.ot_pay)),
            adj: currency(sum(rows, adjustment)),
            net: currency(sum(rows, (b) => b.net)),
          } : undefined}
        />
      )}
      {open && <BreakdownModal breakdown={open} period={period} canEdit={canEdit} onClose={() => setOpenId(null)} />}
    </div>
  )
}
