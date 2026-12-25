import { useMutation, useQueryClient } from '@tanstack/react-query'
import { UserCheck, UserX } from 'lucide-react'
import { approveUser, rejectUser } from '../../api/auth'
import Badge from '../../components/Badge'
import Button from '../../components/Button'
import Table from '../../components/Table'
import { useConfirm } from '../../hooks/useConfirm'
import { useT } from '../../i18n'
import { formatDateTime } from '../../lib/dates'

export default function PendingUsers({ users }) {
  const { t } = useT()
  const qc = useQueryClient()
  const confirm = useConfirm()
  const onSuccess = () => {
    qc.invalidateQueries({ queryKey: ['pending-users'] })
    qc.invalidateQueries({ queryKey: ['all-users'] })
  }
  const approveMut = useMutation({ mutationFn: approveUser, onSuccess })
  const rejectMut = useMutation({ mutationFn: rejectUser, onSuccess })
  const busy = approveMut.isPending || rejectMut.isPending

  const reject = async (user) => {
    const ok = await confirm({
      title: t('users.reject_title'),
      message: t('users.reject_body', { name: user.full_name, email: user.email }),
      confirmLabel: t('users.yes_reject'),
      danger: true,
    })
    if (ok) rejectMut.mutate(user.id)
  }

  return (
    <Table
      rows={users}
      emptyText={t('users.no_pending')}
      columns={[
        { key: 'full_name', label: t('users.col_name') },
        { key: 'email', label: t('users.col_email') },
        { key: 'role', label: t('users.col_role'), render: (u) => <Badge variant="role" value={u.role} /> },
        { key: 'created_at', label: t('users.col_registered'), render: (u) => formatDateTime(u.created_at) },
        {
          key: 'actions', label: t('users.col_actions'),
          render: (u) => (
            <div className="flex gap-2">
              <Button size="sm" variant="success" disabled={busy} onClick={() => approveMut.mutate(u.id)}><UserCheck size={14} /> {t('users.approve')}</Button>
              <Button size="sm" variant="secondary" disabled={busy} onClick={() => reject(u)}><UserX size={14} /> {t('users.reject')}</Button>
            </div>
          ),
        },
      ]}
    />
  )
}
