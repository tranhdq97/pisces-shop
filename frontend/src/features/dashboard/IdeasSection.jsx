import { useState } from 'react'
import { ListTodo, Trash2 } from 'lucide-react'
import Button from '../../components/Button'
import CollapsibleSection from '../../components/CollapsibleSection'
import IconButton from '../../components/IconButton'
import Input from '../../components/Input'
import { useAuth } from '../../hooks/useAuth'
import { useT } from '../../i18n'

const storageKey = (userId) => `pisces-dashboard-ideas:${userId}`

function load(userId) {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey(userId)) ?? '[]')
    return Array.isArray(saved) ? saved.filter((x) => typeof x?.text === 'string') : []
  } catch {
    return []
  }
}

/** Personal notes, kept in this browser only. */
export default function IdeasSection() {
  const { t } = useT()
  const { user } = useAuth()
  const [ideas, setIdeas] = useState(() => load(user.id))
  const [draft, setDraft] = useState('')

  const save = (next) => {
    setIdeas(next)
    try { localStorage.setItem(storageKey(user.id), JSON.stringify(next)) } catch { /* storage blocked or full */ }
  }
  const add = (e) => {
    e.preventDefault()
    save([...ideas, { id: `${Date.now()}`, text: draft.trim(), done: false }])
    setDraft('')
  }

  return (
    <CollapsibleSection title={t('dash.section_ideas')} icon={ListTodo}>
      <form className="flex gap-2" onSubmit={add}>
        <div className="flex-1">
          <Input
            aria-label={t('dash.ideas_placeholder')} placeholder={t('dash.ideas_placeholder')}
            value={draft} onChange={(e) => setDraft(e.target.value)}
          />
        </div>
        <Button type="submit" disabled={!draft.trim()}>{t('dash.ideas_add')}</Button>
      </form>
      {ideas.length === 0 && <p className="py-4 text-center text-sm text-muted">{t('dash.ideas_empty')}</p>}
      <ul className="divide-y divide-border">
        {ideas.map((idea) => (
          <li key={idea.id} className="flex items-center gap-1">
            <label className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-3 text-sm">
              <input
                type="checkbox" checked={Boolean(idea.done)} className="h-5 w-5 flex-shrink-0 accent-brand-600"
                onChange={() => save(ideas.map((x) => (x.id === idea.id ? { ...x, done: !x.done } : x)))}
              />
              <span className={`min-w-0 break-words ${idea.done ? 'text-muted line-through' : 'text-slate-700'}`}>{idea.text}</span>
            </label>
            <IconButton icon={Trash2} tone="danger" label={t('common.delete')} onClick={() => save(ideas.filter((x) => x.id !== idea.id))} />
          </li>
        ))}
      </ul>
      <p className="text-xs text-muted">{t('dash.ideas_storage_note')}</p>
    </CollapsibleSection>
  )
}
