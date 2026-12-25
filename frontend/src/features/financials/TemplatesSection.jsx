import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Pencil, Plus, Tag, Trash2 } from 'lucide-react'
import { apiErr } from '../../api/apiErr'
import { createTemplate, deleteTemplate, updateTemplate } from '../../api/financials'
import Badge from '../../components/Badge'
import Button from '../../components/Button'
import CollapsibleSection from '../../components/CollapsibleSection'
import IconButton from '../../components/IconButton'
import Input from '../../components/Input'
import Modal from '../../components/Modal'
import MoneyInput from '../../components/MoneyInput'
import Notice from '../../components/Notice'
import Table from '../../components/Table'
import { useConfirm } from '../../hooks/useConfirm'
import { useT } from '../../i18n'
import { currency } from '../../lib/money'
import { invalidateCosts } from './invalidateCosts'

function TemplateModal({ template, onClose }) {
  const { t } = useT()
  const qc = useQueryClient()
  const [name, setName] = useState(template?.name ?? '')
  const [amount, setAmount] = useState(template?.default_amount ?? '')
  const [notes, setNotes] = useState(template?.notes ?? '')
  const [active, setActive] = useState(template?.is_active ?? true)

  const saveMut = useMutation({
    mutationFn: () => {
      const body = {
        name: name.trim(), default_amount: amount === '' ? null : Number(amount), notes: notes.trim() || null, is_active: active,
      }
      return template ? updateTemplate(template.id, body) : createTemplate(body)
    },
    onSuccess: () => { invalidateCosts(qc); onClose() },
    onError: () => {}, // shown in the form
  })

  return (
    <Modal open onClose={onClose} title={t(template ? 'fin.edit_template_title' : 'fin.new_template_title')}>
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); saveMut.mutate() }}>
        <Input label={t('fin.template_name_label')} value={name} onChange={(e) => setName(e.target.value)} required autoFocus />
        <MoneyInput label={t('fin.template_default_amount')} value={amount} onValueChange={setAmount} />
        <Input label={t('fin.template_notes_label')} placeholder={t('fin.note_ph')} value={notes} onChange={(e) => setNotes(e.target.value)} />
        {template && (
          <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm text-slate-700">
            <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} className="h-5 w-5 accent-brand-600" />
            {t('fin.template_active')}
          </label>
        )}
        <Notice tone="error">{saveMut.error && apiErr(saveMut.error, t)}</Notice>
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>{t('common.cancel')}</Button>
          <Button type="submit" disabled={!name.trim() || saveMut.isPending}>{t(saveMut.isPending ? 'common.saving' : 'common.save')}</Button>
        </div>
      </form>
    </Modal>
  )
}

export default function TemplatesSection({ templates, canEdit }) {
  const { t } = useT()
  const qc = useQueryClient()
  const confirm = useConfirm()
  const [editing, setEditing] = useState(null) // template | 'new'
  const deleteMut = useMutation({ mutationFn: deleteTemplate, onSuccess: () => invalidateCosts(qc) })

  const remove = async (template) => {
    if (await confirm({ title: template.name, message: t('fin.delete_template_confirm'), danger: true })) deleteMut.mutate(template.id)
  }

  return (
    <CollapsibleSection
      title={t('fin.section_templates')} icon={Tag}
      action={canEdit && <Button size="sm" onClick={() => setEditing('new')}><Plus size={14} /> {t('fin.new_template_btn')}</Button>}
    >
      <Table
        rows={templates}
        emptyText={t('fin.no_templates')}
        rowClass={(x) => (x.is_active ? '' : 'opacity-60')}
        columns={[
          {
            key: 'name', label: t('fin.col_name'),
            render: (x) => <>{x.name} {!x.is_active && <Badge>{t('fin.template_inactive')}</Badge>}</>,
          },
          {
            key: 'default_amount', label: t('fin.template_default_amount'), align: 'right',
            render: (x) => (x.default_amount == null ? '—' : currency(x.default_amount)),
          },
          { key: 'notes', label: t('fin.template_notes_label'), wrap: true, render: (x) => x.notes || '—' },
          ...(canEdit ? [{
            key: 'actions', label: '', align: 'right',
            render: (x) => (
              <>
                <IconButton icon={Pencil} label={t('common.edit')} onClick={() => setEditing(x)} />
                <IconButton icon={Trash2} tone="danger" label={t('common.delete')} onClick={() => remove(x)} />
              </>
            ),
          }] : []),
        ]}
      />
      {editing && <TemplateModal template={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </CollapsibleSection>
  )
}
