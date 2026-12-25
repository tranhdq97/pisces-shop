import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CheckCheck, CreditCard } from 'lucide-react'
import { confirmPayrollRecord, getPayrollRecords } from '../../api/payroll'
import Button from '../../components/Button'
import Spinner from '../../components/Spinner'
import Table from '../../components/Table'
import { useAuth } from '../../hooks/useAuth'
import { useConfirm } from '../../hooks/useConfirm'
import { useT } from '../../i18n'
import { formatDay } from '../../lib/dates'
import { currency } from '../../lib/money'
import { StatusBadge } from './badges'
import PaidDateModal from './PaidDateModal'
import { invalidatePayroll } from './payroll'

/** Payslips as recorded: figures no longer follow later changes to shifts or salaries. */
export default function RecordsTab({ period }) {
  const { t } = useT()
  const qc = useQueryClient()
  const confirm = useConfirm()
  const canEdit = useAuth().can('payroll.edit')
  const [paying, setPaying] = useState(null)
  const { data: records = [], isLoading } = useQuery({
    queryKey: ['payroll-records', period.year, period.month],
    queryFn: () => getPayrollRecords(period.year, period.month),
  })
  const confirmMut = useMutation({
    mutationFn: (record) => confirmPayrollRecord(period.year, period.month, record.user_id),
    onSuccess: () => invalidatePayroll(qc),
  })
  const confirmRecord = async (r) => {
    if (await confirm({ message: t('payroll.confirm_salary_ask', { name: r.user_name, amount: currency(r.total_pay) }) })) confirmMut.mutate(r)
  }
  if (isLoading) return <Spinner />

  const money = (key, label, sign = '') => ({
    key, label, align: 'right', render: (r) => (r[key] > 0 ? `${sign}${currency(r[key])}` : '—'),
  })
  return (
    <>
      <Table
        rows={records} emptyText={t('payroll.records_empty')}
        columns={[
          { key: 'staff', label: t('payroll.col_staff'), render: (r) => <span className="font-medium">{r.user_name}</span> },
          money('basic_pay', t('payroll.col_regular')),
          money('overtime_pay', t('payroll.col_ot')),
          money('bonus', t('payroll.adj_bonus'), '+'),
          money('deduction', t('payroll.adj_deduction'), '−'),
          { key: 'total', label: t('payroll.col_net'), align: 'right', render: (r) => <span className="font-semibold">{currency(r.total_pay)}</span> },
          {
            key: 'status', label: t('payroll.col_status'),
            render: (r) => (
              <>
                <StatusBadge status={r.status} />
                {r.paid_date && <p className="mt-0.5 text-xs text-muted">{formatDay(r.paid_date)}</p>}
              </>
            ),
          },
          ...(canEdit ? [{
            key: 'actions', label: '', align: 'right',
            render: (r) => (
              <>
                {r.status === 'draft' && (
                  <Button size="sm" onClick={() => confirmRecord(r)} disabled={confirmMut.isPending}><CheckCheck size={14} /> {t('payroll.confirm_salary')}</Button>
                )}
                {r.status === 'confirmed' && (
                  <Button size="sm" onClick={() => setPaying(r)}><CreditCard size={14} /> {t('payroll.mark_paid')}</Button>
                )}
              </>
            ),
          }] : []),
        ]}
      />
      {paying && (
        <PaidDateModal period={period} userId={paying.user_id} name={paying.user_name} amount={paying.total_pay} onClose={() => setPaying(null)} />
      )}
    </>
  )
}
