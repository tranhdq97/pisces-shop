import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { KeyRound, Pencil, Power } from 'lucide-react'
import { generateResetToken, setUserActive, setUserPriceTier, updateUserRole } from '../../api/auth'
import { getAssignableRoles } from '../../api/roles'
import Badge from '../../components/Badge'
import Button from '../../components/Button'
import FormModal from '../../components/FormModal'
import IconButton from '../../components/IconButton'
import { Select } from '../../components/Input'
import Modal from '../../components/Modal'
import Notice from '../../components/Notice'
import Table from '../../components/Table'
import { useAuth } from '../../hooks/useAuth'
import { useConfirm } from '../../hooks/useConfirm'
import { useT } from '../../i18n'
import { formatDay, shopDay } from '../../lib/dates'
import { noToast } from '../../lib/noToast'
import { toast } from '../../lib/toast'

const KEY = ['all-users']

function RoleModal({ user, onClose }) {
  const { t } = useT()
  const qc = useQueryClient()
  const [role, setRole] = useState(user.role)
  const { data: roles = [user.role] } = useQuery({ queryKey: ['assignable-roles'], queryFn: getAssignableRoles })
  const saveMut = useMutation({
    mutationFn: () => updateUserRole(user.id, role),
    onSuccess: () => { qc.invalidateQueries({ queryKey: KEY }); onClose() },
    onError: noToast,
  })
  return (
    <FormModal title={t('users.change_role_title')} maxWidth="max-w-md" onClose={onClose} onSubmit={saveMut.mutate} mutation={saveMut} disabled={role === user.role}>
      <p className="text-sm text-muted">{user.full_name} — {user.email}</p>
      <Select label={t('users.col_role')} value={role} onChange={(e) => setRole(e.target.value)}>
        {roles.map((r) => <option key={r} value={r}>{r}</option>)}
      </Select>
    </FormModal>
  )
}

function ResetCodeModal({ name, code, onClose }) {
  const { t } = useT()
  const [copied, setCopied] = useState(false)
  // The clipboard is missing on plain http; the code can still be selected by hand.
  const copy = () => navigator.clipboard?.writeText(code).then(() => setCopied(true), () => {})
  return (
    <Modal open onClose={onClose} title={t('users.reset_token_title')} maxWidth="max-w-md">
      <div className="space-y-4">
        <p className="text-sm text-muted">{t('users.reset_token_for', { name })}</p>
        <code className="block select-all rounded-lg border border-border bg-slate-100 px-4 py-3 text-center font-mono text-xl font-bold tracking-widest text-slate-800">{code}</code>
        <Notice tone="warning">{t('users.reset_token_warning')}</Notice>
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>{t('common.close')}</Button>
          <Button onClick={copy}>{t(copied ? 'users.reset_token_copied' : 'users.reset_token_copy')}</Button>
        </div>
      </div>
    </Modal>
  )
}

export default function StaffTable({ users }) {
  const { t } = useT()
  const { user: me, isSuperadmin } = useAuth()
  const qc = useQueryClient()
  const confirm = useConfirm()
  const [roleUser, setRoleUser] = useState(null)
  const [resetCode, setResetCode] = useState(null) // { name, code }
  const refresh = () => qc.invalidateQueries({ queryKey: KEY })

  const activeMut = useMutation({ mutationFn: ({ id, active }) => setUserActive(id, active), onSuccess: refresh })
  const tierMut = useMutation({
    mutationFn: ({ id, tier }) => setUserPriceTier(id, tier),
    onSuccess: (updated) => {
      refresh()
      toast.success(t('users.price_tier_saved', { name: updated.full_name, tier: t(`users.price_tier_${updated.price_tier}`) }))
    },
  })
  const resetMut = useMutation({
    mutationFn: (user) => generateResetToken(user.id),
    onSuccess: (data, user) => setResetCode({ name: user.full_name, code: data.token }),
  })

  const toggleActive = async (user) => {
    const kind = user.is_active ? 'deactivate' : 'activate'
    const ok = await confirm({
      title: t(`users.${kind}_title`),
      message: t(`users.${kind}_body`, { name: user.full_name }),
      confirmLabel: t(`users.yes_${kind}`),
      danger: user.is_active,
    })
    if (ok) activeMut.mutate({ id: user.id, active: !user.is_active })
  }

  const tierCell = (user) => {
    if (user.role === 'superadmin') return `${t('users.price_tier_retail')} + ${t('users.price_tier_wholesale')}`
    if (!isSuperadmin) return t(`users.price_tier_${user.price_tier}`)
    return (
      <Select
        aria-label={`${t('users.col_price_tier')} ${user.full_name}`}
        value={tierMut.isPending && tierMut.variables.id === user.id ? tierMut.variables.tier : user.price_tier}
        disabled={tierMut.isPending}
        onChange={(e) => tierMut.mutate({ id: user.id, tier: e.target.value })}
      >
        <option value="retail">{t('users.price_tier_retail')}</option>
        <option value="wholesale">{t('users.price_tier_wholesale')}</option>
      </Select>
    )
  }

  return (
    <>
      <Table
        rows={users}
        rowClass={(u) => (u.is_active ? '' : 'opacity-60')}
        columns={[
          { key: 'full_name', label: t('users.col_name'), render: (u) => <span className="font-medium">{u.full_name}</span> },
          { key: 'email', label: t('users.col_email') },
          {
            key: 'role', label: t('users.col_role'),
            render: (u) => (
              <span className="flex items-center">
                <Badge variant="role" value={u.role} />
                {isSuperadmin && u.role !== 'superadmin' && (
                  <IconButton icon={Pencil} label={`${t('users.change_role')} ${u.full_name}`} onClick={() => setRoleUser(u)} />
                )}
              </span>
            ),
          },
          { key: 'price_tier', label: t('users.col_price_tier'), render: tierCell },
          {
            key: 'is_active', label: t('users.col_status'),
            render: (u) => <Badge color={u.is_active ? 'green' : 'gray'}>{t(u.is_active ? 'users.status_active' : 'users.status_inactive')}</Badge>,
          },
          { key: 'created_at', label: t('users.col_registered'), render: (u) => formatDay(shopDay(u.created_at)) },
          {
            key: 'actions', label: t('users.col_actions'),
            render: (u) => u.role !== 'superadmin' && u.id !== me.id && (
              <div className="flex gap-2">
                <Button size="sm" variant="secondary" disabled={resetMut.isPending} onClick={() => resetMut.mutate(u)}>
                  <KeyRound size={14} /> {t('users.reset_token_btn')}
                </Button>
                <Button size="sm" variant="secondary" disabled={activeMut.isPending} className={u.is_active ? 'text-red-600' : 'text-emerald-700'} onClick={() => toggleActive(u)}>
                  <Power size={14} /> {t(u.is_active ? 'users.deactivate' : 'users.activate')}
                </Button>
              </div>
            ),
          },
        ]}
      />
      {roleUser && <RoleModal user={roleUser} onClose={() => setRoleUser(null)} />}
      {resetCode && <ResetCodeModal {...resetCode} onClose={() => setResetCode(null)} />}
    </>
  )
}
