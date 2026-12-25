import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import {
  createSOPCategory, createSOPTask, deleteSOPCategory, deleteSOPTask,
  getSOPAvailableRoles, getSOPCategories, updateSOPCategory, updateSOPTask,
} from '../../api/sop'
import Badge from '../../components/Badge'
import Button from '../../components/Button'
import Checkbox from '../../components/Checkbox'
import CollapsibleSection from '../../components/CollapsibleSection'
import FormModal from '../../components/FormModal'
import IconButton from '../../components/IconButton'
import Input, { Textarea } from '../../components/Input'
import MoneyInput from '../../components/MoneyInput'
import Notice from '../../components/Notice'
import Spinner from '../../components/Spinner'
import { useConfirm } from '../../hooks/useConfirm'
import { useT } from '../../i18n'
import { currency } from '../../lib/money'
import { noToast } from '../../lib/noToast'
import { withKey } from '../../lib/keyed'
import StepsEditor from './StepsEditor'

/** Everything SOP depends on categories and tasks: editor, checklist and the violation form. */
const refreshSop = (qc) => {
  for (const key of ['sop-categories', 'sop-checklist', 'sop-tasks-violations']) qc.invalidateQueries({ queryKey: [key] })
}

/** Steps as the API stores them: no local keys, no empty lines. */
const cleanSteps = (steps) =>
  steps
    .filter((s) => s.type === 'table' || s.content.trim())
    .map((s) => Object.fromEntries(Object.entries(s).filter(([key]) => key !== '_key')))

function TaskModal({ task, categoryId, onClose }) {
  const { t } = useT()
  const qc = useQueryClient()
  const [title, setTitle] = useState(task?.title ?? '')
  const [description, setDescription] = useState(task?.description ?? '')
  const [dueTime, setDueTime] = useState(task?.due_time ?? '')
  const [penalty, setPenalty] = useState(Number(task?.penalty_amount ?? 0))
  const [steps, setSteps] = useState(() => (task?.steps ?? []).map(withKey))

  const saveMut = useMutation({
    mutationFn: () => {
      const body = {
        title: title.trim(),
        // null clears a field; leaving it out would keep the old value.
        description: description.trim() || null,
        due_time: dueTime.trim() || null,
        steps: cleanSteps(steps),
        penalty_amount: Number(penalty) || 0,
      }
      return task ? updateSOPTask(task.id, body) : createSOPTask({ ...body, category_id: categoryId })
    },
    onSuccess: () => { refreshSop(qc); onClose() },
    onError: noToast,
  })

  return (
    <FormModal
      title={task ? `${t('common.edit')} — ${task.title}` : t('sop.new_task')} maxWidth="max-w-2xl"
      onClose={onClose} onSubmit={saveMut.mutate} mutation={saveMut} disabled={!title.trim()}
    >
      <Input label={t('sop.task_title')} value={title} onChange={(e) => setTitle(e.target.value)} required autoFocus maxLength={200} />
      <Textarea label={t('common.desc_opt')} rows={2} value={description} onChange={(e) => setDescription(e.target.value)} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Input label={t('sop.due_time')} placeholder={t('sop.due_ph')} maxLength={20} value={dueTime} onChange={(e) => setDueTime(e.target.value)} />
        <MoneyInput label={t('sop.penalty_default')} value={penalty} onValueChange={setPenalty} />
      </div>
      <p className="text-xs text-muted">{t('sop.penalty_hint')}</p>
      <StepsEditor steps={steps} onChange={setSteps} />
    </FormModal>
  )
}

function CategoryModal({ category, roles, onClose }) {
  const { t } = useT()
  const qc = useQueryClient()
  const [name, setName] = useState(category?.name ?? '')
  const [sortOrder, setSortOrder] = useState(category?.sort_order ?? 0)
  const [allowed, setAllowed] = useState(category?.allowed_roles ?? [])

  const saveMut = useMutation({
    mutationFn: () => {
      const body = { name: name.trim(), sort_order: Number(sortOrder) || 0, allowed_roles: allowed }
      return category ? updateSOPCategory(category.id, body) : createSOPCategory(body)
    },
    onSuccess: () => { refreshSop(qc); onClose() },
    onError: noToast,
  })

  return (
    <FormModal
      title={category ? `${t('common.edit')} — ${category.name}` : t('sop.new_category')}
      onClose={onClose} onSubmit={saveMut.mutate} mutation={saveMut} disabled={!name.trim()}
    >
      <Input label={t('sop.cat_name')} value={name} onChange={(e) => setName(e.target.value)} required autoFocus maxLength={100} />
      <Input label={t('sop.cat_sort')} type="number" min={0} value={sortOrder} onChange={(e) => setSortOrder(e.target.value)} />
      <fieldset>
        <legend className="text-sm font-medium text-slate-700">{t('sop.assign_roles')}</legend>
        <div className="grid grid-cols-2 gap-x-4 sm:grid-cols-3">
          {roles.map((r) => (
            <Checkbox key={r} label={r} checked={allowed.includes(r)} onChange={(on) => setAllowed(on ? [...allowed, r] : allowed.filter((x) => x !== r))} />
          ))}
        </div>
      </fieldset>
      {allowed.length === 0 && <Notice tone="warning">{t('sop.roles_empty_checklist_hint')}</Notice>}
    </FormModal>
  )
}

function CategorySection({ category, onEditCategory, onEditTask, onNewTask }) {
  const { t } = useT()
  const qc = useQueryClient()
  const confirm = useConfirm()
  const onSuccess = () => refreshSop(qc)
  const deleteCategoryMut = useMutation({ mutationFn: deleteSOPCategory, onSuccess })
  const deleteTaskMut = useMutation({ mutationFn: deleteSOPTask, onSuccess })
  const removeCategory = async () => {
    if (await confirm({ title: category.name, message: t('sop.delete_cat_confirm'), danger: true })) deleteCategoryMut.mutate(category.id)
  }
  const removeTask = async (task) => {
    if (await confirm({ title: task.title, message: t('sop.delete_task_confirm'), danger: true })) deleteTaskMut.mutate(task.id)
  }

  return (
    <CollapsibleSection
      title={`${category.name} (${category.tasks.length})`}
      action={(
        <>
          <IconButton icon={Pencil} label={`${t('common.edit')} ${category.name}`} onClick={onEditCategory} />
          <IconButton icon={Trash2} tone="danger" label={`${t('common.delete')} ${category.name}`} onClick={removeCategory} />
        </>
      )}
    >
      <p className="flex flex-wrap items-center gap-1.5 text-xs text-muted">
        {t('sop.cat_roles_label')}
        {category.allowed_roles.map((r) => <Badge key={r} color="blue">{r}</Badge>)}
        {category.allowed_roles.length === 0 && <Badge color="yellow">{t('sop.no_roles_badge')}</Badge>}
      </p>
      <ul className="divide-y divide-border">
        {category.tasks.map((task) => (
          <li key={task.id} className="flex items-center gap-1 py-1">
            <div className="min-w-0 flex-1">
              <p className="break-words text-sm font-medium text-slate-800">{task.title}</p>
              <p className="text-xs text-muted">
                {[
                  task.due_time,
                  task.steps.length > 0 && t('sop.steps_count', { n: task.steps.length }),
                  task.penalty_amount > 0 && `${t('sop.penalty_chip')}: ${currency(task.penalty_amount)}`,
                ].filter(Boolean).join(' · ')}
              </p>
            </div>
            <IconButton icon={Pencil} label={`${t('common.edit')} ${task.title}`} onClick={() => onEditTask(task)} />
            <IconButton icon={Trash2} tone="danger" label={`${t('common.delete')} ${task.title}`} onClick={() => removeTask(task)} />
          </li>
        ))}
      </ul>
      <Button size="sm" variant="secondary" onClick={onNewTask}><Plus size={14} /> {t('sop.add_task_btn')}</Button>
    </CollapsibleSection>
  )
}

export default function Editor() {
  const { t } = useT()
  const [dialog, setDialog] = useState(null) // { type: 'category', category? } | { type: 'task', categoryId, task? }
  const { data: categories = [], isLoading } = useQuery({ queryKey: ['sop-categories'], queryFn: getSOPCategories })
  const { data: roles = [] } = useQuery({ queryKey: ['sop-available-roles'], queryFn: getSOPAvailableRoles })
  const close = () => setDialog(null)

  if (isLoading) return <Spinner />
  return (
    <div className="space-y-3">
      <div className="flex justify-end">
        <Button onClick={() => setDialog({ type: 'category' })}><Plus size={16} /> {t('sop.new_cat_btn')}</Button>
      </div>
      {categories.length === 0 && <p className="py-16 text-center text-sm text-muted">{t('sop.no_categories')}</p>}
      {categories.map((category) => (
        <CategorySection
          key={category.id} category={category}
          onEditCategory={() => setDialog({ type: 'category', category })}
          onEditTask={(task) => setDialog({ type: 'task', categoryId: category.id, task })}
          onNewTask={() => setDialog({ type: 'task', categoryId: category.id })}
        />
      ))}
      {dialog?.type === 'category' && <CategoryModal category={dialog.category} roles={roles} onClose={close} />}
      {dialog?.type === 'task' && <TaskModal task={dialog.task} categoryId={dialog.categoryId} onClose={close} />}
    </div>
  )
}
