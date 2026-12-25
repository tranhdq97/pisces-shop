import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus, ShieldCheck, Trash2 } from 'lucide-react'
import { assignPermissions, createRole, deleteRole, getAvailablePermissions, getRoles } from '../api/roles'
import Button from '../components/Button'
import CollapsibleSection from '../components/CollapsibleSection'
import FormModal from '../components/FormModal'
import IconButton from '../components/IconButton'
import Input from '../components/Input'
import Notice from '../components/Notice'
import Spinner from '../components/Spinner'
import PermissionEditor from '../features/roles/PermissionEditor'
import { samePermissions } from '../features/roles/permissions'
import { useConfirm } from '../hooks/useConfirm'
import { usePageTitle } from '../hooks/usePageTitle'
import { useT } from '../i18n'
import { noToast } from '../lib/noToast'
import { toast } from '../lib/toast'

const KEY = ['roles']

function RoleCard({ role, available }) {
  const { t } = useT()
  const qc = useQueryClient()
  const confirm = useConfirm()
  const [draft, setDraft] = useState(null) // null = nothing changed
  const selected = draft ?? role.permissions
  const dirty = draft != null && !samePermissions(draft, role.permissions)
  const refresh = () => qc.invalidateQueries({ queryKey: KEY })

  const saveMut = useMutation({
    mutationFn: () => assignPermissions(role.name, selected),
    onSuccess: async () => {
      await refresh()
      setDraft(null)
      toast.success(t('common.saved'))
    },
  })
  const deleteMut = useMutation({ mutationFn: () => deleteRole(role.name), onSuccess: refresh })
  const remove = async () => {
    if (await confirm({ message: t('roles.delete_confirm', { name: role.name }), danger: true })) deleteMut.mutate()
  }

  return (
    <CollapsibleSection
      defaultOpen={false}
      title={(
        <>
          {role.name}{' '}
          <span className="font-normal text-muted">
            {t('roles.perm_count', { n: role.permissions.length })}{role.is_system && ` · ${t('roles.system')}`}
          </span>
        </>
      )}
      action={!role.is_system && (
        <IconButton icon={Trash2} tone="danger" label={`${t('common.delete')} ${role.name}`} onClick={remove} disabled={deleteMut.isPending} />
      )}
    >
      <PermissionEditor available={available} selected={selected} onChange={setDraft} />
      {dirty && (
        <div className="flex justify-end gap-2 border-t border-border pt-3">
          <Button variant="secondary" onClick={() => setDraft(null)}>{t('roles.discard')}</Button>
          <Button onClick={() => saveMut.mutate()} disabled={saveMut.isPending}>
            {t(saveMut.isPending ? 'common.saving' : 'roles.save_perms')}
          </Button>
        </div>
      )}
    </CollapsibleSection>
  )
}

function NewRoleModal({ available, onClose }) {
  const { t } = useT()
  const qc = useQueryClient()
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [permissions, setPermissions] = useState([])

  const createMut = useMutation({
    mutationFn: async () => {
      const role = await createRole({ name, description: description.trim() || undefined })
      try {
        if (permissions.length > 0) await assignPermissions(role.name, permissions)
      } catch (error) {
        // Creating again would fail with "already exists", so remove the empty role first.
        await deleteRole(role.name).catch(() => {})
        throw error
      }
    },
    onSuccess: onClose,
    onError: noToast,
    onSettled: () => qc.invalidateQueries({ queryKey: KEY }),
  })

  return (
    <FormModal
      title={t('roles.new_modal')} maxWidth="max-w-2xl" submitLabel={t('roles.create_btn')}
      onClose={onClose} onSubmit={createMut.mutate} mutation={createMut}
    >
      <Input
        label={t('roles.name_label')} placeholder="cashier" required autoFocus
        minLength={2} maxLength={50} pattern="[a-z][a-z0-9_]*" title={t('roles.name_label')}
        value={name} onChange={(e) => setName(e.target.value.toLowerCase())}
      />
      <Input label={t('roles.desc_label')} value={description} onChange={(e) => setDescription(e.target.value)} />
      <PermissionEditor available={available} selected={permissions} onChange={setPermissions} />
    </FormModal>
  )
}

export default function Roles() {
  const { t } = useT()
  usePageTitle(t('nav.roles'))
  const [adding, setAdding] = useState(false)
  const { data: roles = [], isLoading } = useQuery({ queryKey: KEY, queryFn: getRoles })
  const { data: available = [] } = useQuery({
    queryKey: ['available-permissions'], queryFn: getAvailablePermissions, staleTime: Infinity,
  })

  if (isLoading) return <Spinner />
  // Superadmin always holds every permission, so there is nothing to edit.
  const editable = roles.filter((r) => r.name !== 'superadmin')
  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <div className="flex items-center justify-between">
        <p className="flex items-center gap-2 text-sm text-muted"><ShieldCheck size={16} /> {t('roles.count', { n: editable.length })}</p>
        <Button onClick={() => setAdding(true)}><Plus size={16} /> {t('roles.new_btn')}</Button>
      </div>
      <Notice>{t('roles.superadmin_note')}</Notice>
      {editable.map((role) => <RoleCard key={role.id} role={role} available={available} />)}
      {adding && <NewRoleModal available={available} onClose={() => setAdding(false)} />}
    </div>
  )
}
