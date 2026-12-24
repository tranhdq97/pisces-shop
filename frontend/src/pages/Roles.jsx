import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Plus, Trash2, ShieldCheck, ChevronDown, ChevronRight } from 'lucide-react'
import Layout from '../components/Layout'
import Button from '../components/Button'
import Input from '../components/Input'
import Modal from '../components/Modal'
import Spinner from '../components/Spinner'
import Badge from '../components/Badge'
import { getRoles, getAvailablePermissions, createRole, assignPermissions, deleteRole } from '../api/roles'
import { useT } from '../i18n'
import { apiErr } from '../api/apiErr'

// Display order + grouping. Payment is its own group so it can be granted
// independently of order editing; unknown permissions land in "other".
const PERM_GROUPS = [
  ['orders',     ['orders.view', 'orders.edit', 'orders.start']],
  ['payment',    ['tables.pay', 'cashier.view', 'cashier.manage']],
  ['tables',     ['tables.view', 'tables.edit', 'tables.clear']],
  ['menu',       ['menu.view', 'menu.edit']],
  ['recipe',     ['recipe.view', 'recipe.edit']],
  ['inventory',  ['inventory.view', 'inventory.edit']],
  ['sop',        ['sop.view', 'sop.edit', 'sop.violation_review']],
  ['payroll',    ['payroll.hours_submit', 'payroll.hours_approve', 'payroll.view', 'payroll.edit']],
  ['financials', ['financials.view', 'financials.edit']],
  ['dashboard',  ['dashboard.view']],
  ['users',      ['users.manage']],
  ['roles',      ['roles.manage']],
]

function groupPerms(perms) {
  const available = new Set(perms)
  const placed = new Set()
  const groups = []
  for (const [key, keys] of PERM_GROUPS) {
    const present = keys.filter((p) => available.has(p))
    present.forEach((p) => placed.add(p))
    if (present.length) groups.push([key, present])
  }
  const rest = perms.filter((p) => !placed.has(p))
  if (rest.length) groups.push(['other', rest])
  return groups
}

/** Translated label, falling back to the raw permission code when no translation exists. */
function permLabel(t, p) {
  const key = `perm.${p.replace('.', '_')}`
  const label = t(key)
  return label === key ? p : label
}

// ── Permission checkbox group ─────────────────────────────────────────────────
function PermissionEditor({ allPerms, selected, onChange, readonly }) {
  const { t } = useT()
  const groups = groupPerms(allPerms)
  return (
    <div className="space-y-4">
      {groups.map(([ns, perms]) => (
        <div key={ns}>
          <p className="text-xs font-semibold uppercase tracking-wide text-muted mb-1.5">
            {t(`perm.group_${ns}`)}
          </p>
          {ns === 'payment' && (
            <p className="text-xs text-slate-500 mb-2">{t('perm.group_payment_hint')}</p>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            {perms.map((p) => (
              <label key={p} className={`flex items-center gap-2.5 px-3 py-2 rounded-lg border cursor-pointer transition-colors ${
                selected.includes(p)
                  ? 'bg-brand-50 border-brand-200'
                  : 'bg-white border-border hover:bg-slate-50'
              } ${readonly ? 'opacity-60 cursor-default' : ''}`}>
                <input
                  type="checkbox"
                  checked={selected.includes(p)}
                  disabled={readonly}
                  onChange={() => {
                    if (readonly) return
                    onChange(
                      selected.includes(p)
                        ? selected.filter((x) => x !== p)
                        : [...selected, p]
                    )
                  }}
                  className="w-4 h-4 shrink-0 accent-brand-500"
                />
                <span className="text-sm text-slate-700">{permLabel(t, p)}</span>
              </label>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}

// ── Role card ─────────────────────────────────────────────────────────────────
function RoleCard({ role, allPerms, onRefresh }) {
  const { t } = useT()
  const [expanded, setExpanded] = useState(false)
  const [localPerms, setLocalPerms] = useState(role.permissions)
  const [dirty, setDirty] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)

  const saveMutation = useMutation({
    mutationFn: () => assignPermissions(role.name, localPerms),
    onSuccess: () => { onRefresh(); setDirty(false) },
  })

  const deleteMutation = useMutation({
    mutationFn: () => deleteRole(role.name),
    onSuccess: () => { onRefresh(); setConfirmDelete(false) },
  })

  const handlePermsChange = (newPerms) => {
    setLocalPerms(newPerms)
    setDirty(true)
  }

  return (
    <div className="bg-card rounded-xl border border-border overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3">
        <button
          onClick={() => setExpanded((e) => !e)}
          className="flex items-center gap-3 flex-1 text-left"
        >
          {expanded ? <ChevronDown size={16} className="text-muted" /> : <ChevronRight size={16} className="text-muted" />}
          <span className="font-semibold text-slate-800 capitalize">{role.name}</span>
          {role.is_system && (
            <span className="text-xs bg-slate-100 text-slate-500 px-2 py-0.5 rounded-full">{t('roles.system')}</span>
          )}
          <span className="text-xs text-muted ml-2">{t('roles.perm_count', { n: role.permissions.length })}</span>
        </button>
        {!role.is_system && (
          <button
            onClick={() => setConfirmDelete(true)}
            className="p-1.5 rounded-lg hover:bg-red-50 text-slate-400 hover:text-red-500 transition-colors"
          >
            <Trash2 size={14} />
          </button>
        )}
      </div>

      {/* Permission editor */}
      {expanded && (
        <div className="border-t border-border px-4 py-4 space-y-4">
          <PermissionEditor
            allPerms={allPerms}
            selected={localPerms}
            onChange={handlePermsChange}
            readonly={role.is_system && role.name === 'superadmin'}
          />
          {dirty && (
            <div className="flex justify-end gap-2 pt-2 border-t border-border">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => { setLocalPerms(role.permissions); setDirty(false) }}
              >
                {t('roles.discard')}
              </Button>
              <Button
                size="sm"
                onClick={() => saveMutation.mutate()}
                disabled={saveMutation.isPending}
              >
                {saveMutation.isPending ? t('common.saving') : t('roles.save_perms')}
              </Button>
            </div>
          )}
          {saveMutation.isError && (
            <p className="text-sm text-red-600">{apiErr(saveMutation.error, t)}</p>
          )}
        </div>
      )}

      {/* Delete confirm */}
      {confirmDelete && (
        <div className="border-t border-border px-4 py-3 bg-red-50 flex items-center justify-between gap-3">
          <p className="text-sm text-red-700">{t('roles.delete_confirm', { name: role.name })}</p>
          <div className="flex gap-2 shrink-0">
            <Button variant="secondary" size="sm" onClick={() => setConfirmDelete(false)}>{t('common.cancel')}</Button>
            <Button
              variant="danger"
              size="sm"
              onClick={() => deleteMutation.mutate()}
              disabled={deleteMutation.isPending}
            >
              {deleteMutation.isPending ? t('roles.deleting') : t('common.delete')}
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}

// ── Page ──────────────────────────────────────────────────────────────────────
export default function Roles() {
  const { t } = useT()
  const qc = useQueryClient()
  const [addOpen, setAddOpen] = useState(false)
  const [newName, setNewName] = useState('')
  const [newDesc, setNewDesc] = useState('')
  const [newPerms, setNewPerms] = useState([])
  const [formErr, setFormErr] = useState('')

  const { data: roles = [], isLoading: rolesLoading } = useQuery({
    queryKey: ['roles'],
    queryFn: getRoles,
  })

  const { data: allPerms = [] } = useQuery({
    queryKey: ['available-permissions'],
    queryFn: getAvailablePermissions,
  })

  const refresh = () => qc.invalidateQueries({ queryKey: ['roles'] })

  const createMutation = useMutation({
    mutationFn: async () => {
      const role = await createRole({ name: newName, description: newDesc || undefined })
      if (newPerms.length > 0) await assignPermissions(newName, newPerms)
      return role
    },
    onSuccess: () => {
      refresh()
      setAddOpen(false)
      setNewName(''); setNewDesc(''); setNewPerms([]); setFormErr('')
    },
    onError: (e) => setFormErr(apiErr(e, t)),
  })

  return (
    <Layout title={t('nav.roles')}>
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <p className="text-sm text-muted flex items-center gap-2">
          <ShieldCheck size={16} />
          {t('roles.count', { n: roles.length })}
        </p>
        <Button size="sm" onClick={() => { setFormErr(''); setAddOpen(true) }}>
          <Plus size={16} /> {t('roles.new_btn')}
        </Button>
      </div>

      {rolesLoading ? <Spinner /> : (
        <div className="space-y-3">
          {roles.filter((r) => r.name !== 'superadmin').map((role) => (
            <RoleCard
              key={role.id}
              role={role}
              allPerms={allPerms}
              onRefresh={refresh}
            />
          ))}
        </div>
      )}

      {/* New Role modal */}
      <Modal open={addOpen} onClose={() => setAddOpen(false)} title={t('roles.new_modal')}>
        <form
          onSubmit={(e) => { e.preventDefault(); createMutation.mutate() }}
          className="space-y-4"
        >
          <Input
            label={t('roles.name_label')}
            placeholder="cashier"
            value={newName}
            onChange={(e) => setNewName(e.target.value.toLowerCase())}
            required
            autoFocus
          />
          <Input
            label={t('roles.desc_label')}
            value={newDesc}
            onChange={(e) => setNewDesc(e.target.value)}
          />
          <div>
            <p className="text-sm font-medium text-slate-700 mb-2">{t('roles.perms_label')}</p>
            <PermissionEditor allPerms={allPerms} selected={newPerms} onChange={setNewPerms} />
          </div>
          {formErr && <p className="text-sm text-red-500">{formErr}</p>}
          <div className="flex justify-end pt-2">
            <Button type="submit" disabled={createMutation.isPending}>
              {createMutation.isPending ? t('roles.creating') : t('roles.create_btn')}
            </Button>
          </div>
        </form>
      </Modal>
    </Layout>
  )
}
