import { useState } from 'react'
import { Banknote, CalendarDays, CheckCheck, Clock, Users } from 'lucide-react'
import PeriodPicker from '../components/PeriodPicker'
import Tabs from '../components/Tabs'
import HoursTab from '../features/payroll/HoursTab'
import RecordsTab from '../features/payroll/RecordsTab'
import SalaryTab from '../features/payroll/SalaryTab'
import ScheduleTab from '../features/payroll/ScheduleTab'
import StaffTab from '../features/payroll/StaffTab'
import { useAuth } from '../hooks/useAuth'
import { usePageTitle } from '../hooks/usePageTitle'
import { useT } from '../i18n'
import { addMonths, shopMonth } from '../lib/dates'

const PANELS = { hours: HoursTab, schedule: ScheduleTab, payroll: SalaryTab, staff: StaffTab, records: RecordsTab }

export default function Payroll() {
  const { t } = useT()
  usePageTitle(t('payroll.title'))
  const { can } = useAuth()
  const canView = can('payroll.view')
  const [period, setPeriod] = useState(shopMonth)
  const [tab, setTab] = useState(canView ? 'payroll' : 'hours')

  const tabs = [
    { id: 'hours', label: t('payroll.tab_hours'), icon: Clock },
    { id: 'schedule', label: t('payroll.tab_schedule'), icon: CalendarDays },
    ...(can('payroll.view', 'payroll.hours_submit') ? [{ id: 'payroll', label: t('payroll.tab_payroll'), icon: Banknote }] : []),
    ...(canView ? [
      { id: 'records', label: t('payroll.tab_records'), icon: CheckCheck },
      { id: 'staff', label: t('payroll.tab_staff'), icon: Users },
    ] : []),
  ]
  const Panel = PANELS[tab]

  return (
    <div className="space-y-4">
      <PeriodPicker
        label={t('payroll.period', period)}
        prevLabel={t('fin.prev_month')} nextLabel={t('fin.next_month')}
        onStep={(n) => setPeriod((p) => addMonths(p, n))}
      />
      <Tabs label={t('payroll.title')} value={tab} onChange={setTab} tabs={tabs} />
      <Panel period={period} />
    </div>
  )
}
