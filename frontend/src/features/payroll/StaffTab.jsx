import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Pencil, Plus } from 'lucide-react'
import { getPayrollPeople, getStaffProfiles } from '../../api/payroll'
import Button from '../../components/Button'
import IconButton from '../../components/IconButton'
import Spinner from '../../components/Spinner'
import Table from '../../components/Table'
import { useAuth } from '../../hooks/useAuth'
import { useT } from '../../i18n'
import { currency } from '../../lib/money'
import { roleLabel } from './payroll'
import RoleDefaults from './RoleDefaults'
import StaffProfileModal from './StaffProfileModal'

export default function StaffTab() {
  const { t } = useT()
  const canEdit = useAuth().can('payroll.edit')
  const [editing, setEditing] = useState(null) // profile | 'new'
  const { data: profiles = [], isLoading } = useQuery({ queryKey: ['payroll-staff'], queryFn: getStaffProfiles })
  const { data: people = [] } = useQuery({ queryKey: ['payroll-people'], queryFn: getPayrollPeople, enabled: canEdit })
  if (isLoading) return <Spinner />

  const withProfile = new Set(profiles.map((p) => p.user_id))
  const without = people.filter((p) => !withProfile.has(p.id))
  const schedule = (p) => [
    p.working_days_per_month != null && `${p.working_days_per_month} ${t('payroll.staff_days_abbr')}`,
    p.hours_per_day != null && `${p.hours_per_day} ${t('payroll.staff_hours_day_abbr')}`,
    p.weekly_hours != null && `${p.weekly_hours} ${t('payroll.staff_hours_week_abbr')}`,
  ].filter(Boolean).join(' · ')

  return (
    <div className="space-y-4">
      <RoleDefaults canEdit={canEdit} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-2xl text-sm text-muted">{t('payroll.staff_info')}</p>
        {canEdit && without.length > 0 && <Button onClick={() => setEditing('new')}><Plus size={16} /> {t('payroll.add_staff')}</Button>}
      </div>
      <Table
        rows={profiles} emptyText={t('payroll.no_staff')}
        columns={[
          {
            key: 'staff', label: t('payroll.col_staff'),
            render: (p) => (
              <>
                <p className="font-medium">{p.user_name}</p>
                <p className="text-xs text-muted">{roleLabel(p.user_role, t)} · {p.user_email}</p>
              </>
            ),
          },
          { key: 'monthly', label: t('payroll.col_monthly_salary'), align: 'right', render: (p) => (p.monthly_base_salary != null ? currency(p.monthly_base_salary) : '—') },
          { key: 'hourly', label: t('payroll.col_hourly'), align: 'right', render: (p) => (p.hourly_rate != null ? currency(p.hourly_rate) : '—') },
          { key: 'schedule', label: t('payroll.staff_schedule_section'), render: (p) => schedule(p) || '—' },
          ...(canEdit ? [{
            key: 'actions', label: '', align: 'right',
            render: (p) => <IconButton icon={Pencil} label={`${t('common.edit')} ${p.user_name}`} onClick={() => setEditing(p)} />,
          }] : []),
        ]}
      />
      {editing && <StaffProfileModal profile={editing === 'new' ? null : editing} people={without} onClose={() => setEditing(null)} />}
    </div>
  )
}
