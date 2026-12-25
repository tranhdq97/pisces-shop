import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { UserPlus, Users as UsersIcon } from 'lucide-react'
import { getAllUsers, getPendingUsers } from '../api/auth'
import { Select } from '../components/Input'
import Spinner from '../components/Spinner'
import Tabs from '../components/Tabs'
import PendingUsers from '../features/users/PendingUsers'
import StaffTable from '../features/users/StaffTable'
import { usePageTitle } from '../hooks/usePageTitle'
import { useT } from '../i18n'

export default function Users() {
  const { t } = useT()
  usePageTitle(t('nav.users'))
  const [pickedTab, setPickedTab] = useState(null)
  const [tier, setTier] = useState('')

  const { data: pending = [], isLoading: pendingLoading } = useQuery({ queryKey: ['pending-users'], queryFn: getPendingUsers })
  const { data: users = [], isLoading: usersLoading } = useQuery({ queryKey: ['all-users'], queryFn: getAllUsers })
  if (pendingLoading || usersLoading) return <Spinner />

  // New registrations come first until someone picks a tab.
  const tab = pickedTab ?? (pending.length > 0 ? 'pending' : 'staff')
  const visible = users.filter((u) => !tier || u.role === 'superadmin' || u.price_tier === tier)

  return (
    <div className="space-y-4">
      <Tabs
        label={t('nav.users')} value={tab} onChange={setPickedTab}
        tabs={[
          { id: 'staff', label: t('users.tab_all'), icon: UsersIcon },
          { id: 'pending', label: t('users.tab_pending'), icon: UserPlus, badge: pending.length },
        ]}
      />
      {tab === 'pending' ? <PendingUsers users={pending} /> : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-muted">{t('users.staff_count', { n: visible.length })}</p>
            <div>
              <Select aria-label={t('users.col_price_tier')} value={tier} onChange={(e) => setTier(e.target.value)}>
                <option value="">{t('users.price_tier_filter_all')}</option>
                <option value="retail">{t('users.price_tier_retail')}</option>
                <option value="wholesale">{t('users.price_tier_wholesale')}</option>
              </Select>
            </div>
          </div>
          <StaffTable users={visible} />
        </>
      )}
    </div>
  )
}
