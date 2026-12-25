import { useSearchParams } from 'react-router-dom'
import { ClipboardList, FileWarning, Pencil } from 'lucide-react'
import Notice from '../components/Notice'
import Tabs from '../components/Tabs'
import Checklist from '../features/sop/Checklist'
import Editor from '../features/sop/Editor'
import Violations from '../features/sop/Violations'
import { useAuth } from '../hooks/useAuth'
import { usePageTitle } from '../hooks/usePageTitle'
import { useT } from '../i18n'

export default function SOP() {
  const { t } = useT()
  usePageTitle(t('sop.title'))
  const { user, can } = useAuth()
  const [searchParams, setSearchParams] = useSearchParams()

  const tabs = [
    { id: 'tasks', label: t('sop.tab_tasks'), icon: ClipboardList, Panel: Checklist },
    can('sop.edit') && { id: 'editor', label: t('sop.tab_editor'), icon: Pencil, Panel: Editor },
    // Accounts still waiting for approval only see the checklist.
    user.is_approved && { id: 'reports', label: t('sop.tab_reports'), icon: FileWarning, Panel: Violations },
  ].filter(Boolean)
  const active = tabs.find((x) => x.id === searchParams.get('tab')) ?? tabs[0]

  return (
    <div className="space-y-4">
      {!user.is_approved && <Notice tone="warning">{t('sop.training_notice')}</Notice>}
      {tabs.length > 1 && (
        <Tabs label={t('sop.title')} value={active.id} tabs={tabs} onChange={(id) => setSearchParams(id === 'tasks' ? {} : { tab: id }, { replace: true })} />
      )}
      <active.Panel />
    </div>
  )
}
