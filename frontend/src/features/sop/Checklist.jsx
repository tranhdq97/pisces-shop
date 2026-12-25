import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CheckCircle, Circle } from 'lucide-react'
import { completeTask, getChecklist, resetTask } from '../../api/sop'
import Badge from '../../components/Badge'
import Card from '../../components/Card'
import CollapsibleSection from '../../components/CollapsibleSection'
import Spinner from '../../components/Spinner'
import { useT } from '../../i18n'
import { formatDayHeading } from '../../lib/dates'
import { currency } from '../../lib/money'
import StepList from './StepList'

const KEY = ['sop-checklist']

function groupByCategory(tasks) {
  const groups = new Map()
  for (const task of tasks) {
    const group = groups.get(task.category_id) ?? { id: task.category_id, name: task.category_name, tasks: [] }
    group.tasks.push(task)
    groups.set(task.category_id, group)
  }
  return [...groups.values()]
}

/** Tick at once; the server's answer (or a failure) then replaces the guess. */
function useToggleTask() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (task) => (task.is_completed_today ? resetTask(task.id) : completeTask(task.id)),
    onMutate: async (task) => {
      await qc.cancelQueries({ queryKey: KEY })
      const done = !task.is_completed_today
      qc.setQueryData(KEY, (list) => list && {
        ...list,
        completed_tasks: list.completed_tasks + (done ? 1 : -1),
        tasks: list.tasks.map((x) => (x.id === task.id ? { ...x, is_completed_today: done } : x)),
      })
    },
    onSettled: () => qc.invalidateQueries({ queryKey: KEY }),
  })
}

function TaskRow({ task, onToggle }) {
  const { t } = useT()
  const done = task.is_completed_today
  const Icon = done ? CheckCircle : Circle
  return (
    <li className="flex items-start gap-1 py-1">
      <button
        type="button" role="checkbox" aria-checked={done} aria-label={task.title} onClick={onToggle}
        className={`flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-lg hover:bg-slate-100 ${done ? 'text-emerald-600' : 'text-slate-400'}`}
      >
        <Icon size={24} />
      </button>
      <div className="min-w-0 flex-1 py-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <p className={`break-words text-sm font-medium ${done ? 'text-muted line-through' : 'text-slate-800'}`}>{task.title}</p>
          {task.due_time && <Badge>{task.due_time}</Badge>}
          {task.penalty_amount > 0 && <Badge color="yellow">{t('sop.penalty_chip')}: {currency(task.penalty_amount)}</Badge>}
        </div>
        {task.description && <p className="mt-0.5 whitespace-pre-wrap text-sm text-muted">{task.description}</p>}
        <StepList steps={task.steps} />
      </div>
    </li>
  )
}

export default function Checklist() {
  const { t, lang } = useT()
  const { data, isLoading } = useQuery({ queryKey: KEY, queryFn: () => getChecklist(), refetchOnWindowFocus: true })
  const toggleMut = useToggleTask()
  if (isLoading) return <Spinner />
  if (!data) return <p className="py-16 text-center text-sm text-muted">{t('common.load_failed')}</p>

  const { completed_tasks: done, total_tasks: total } = data
  const percent = total > 0 ? Math.round((done / total) * 100) : 0
  return (
    <div className="space-y-3">
      <Card className="space-y-2 p-4">
        <div className="flex items-end justify-between gap-3">
          <div>
            <p className="text-sm font-semibold text-slate-800">{formatDayHeading(data.date, lang)}</p>
            <p className="text-xs text-muted">{t('sop.tasks_done', { done, total, role: data.role })}</p>
          </div>
          <p className={`text-sm font-bold ${percent === 100 ? 'text-emerald-700' : 'text-brand-600'}`}>{percent}%</p>
        </div>
        <div className="h-2.5 overflow-hidden rounded-full bg-slate-200" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} aria-label={t('sop.tab_tasks')}>
          <div className={`h-full rounded-full transition-all ${percent === 100 ? 'bg-emerald-500' : 'bg-brand-500'}`} style={{ width: `${percent}%` }} />
        </div>
      </Card>
      {data.tasks.length === 0 && <p className="py-16 text-center text-sm text-muted">{t('sop.no_tasks')}</p>}
      {groupByCategory(data.tasks).map((group) => (
        <CollapsibleSection key={group.id} title={`${group.name} (${group.tasks.filter((x) => x.is_completed_today).length}/${group.tasks.length})`}>
          <ul className="-my-3 -ml-2 divide-y divide-border">
            {group.tasks.map((task) => <TaskRow key={task.id} task={task} onToggle={() => toggleMut.mutate(task)} />)}
          </ul>
        </CollapsibleSection>
      ))}
    </div>
  )
}
