import Badge from '../../components/Badge'
import { useT } from '../../i18n'

const STATUS_COLOR = {
  pending: 'yellow', approved: 'green', rejected: 'red', // work entries
  draft: 'gray', confirmed: 'blue', paid: 'green', // payslips
}
const TYPE_COLOR = { regular: 'gray', overtime: 'orange', leave: 'purple', scheduled: 'blue' }

export function StatusBadge({ status }) {
  const { t } = useT()
  return <Badge color={STATUS_COLOR[status]}>{t(`payroll.status_${status}`)}</Badge>
}

export function EntryTypeBadge({ entry }) {
  const { t } = useT()
  const { entry_type: type, ot_multiplier: multiplier } = entry
  return <Badge color={TYPE_COLOR[type]}>{type === 'overtime' ? `OT ×${multiplier ?? ''}` : t(`payroll.entry_${type}`)}</Badge>
}
