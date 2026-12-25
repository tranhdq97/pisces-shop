import { Plus, Trash2 } from 'lucide-react'
import Button from '../../components/Button'
import IconButton from '../../components/IconButton'
import { Textarea } from '../../components/Input'
import { useT } from '../../i18n'
import { withKey } from '../../lib/keyed'

/** `steps`: [{ _key, description }] */
export default function StepsEditor({ steps, onChange }) {
  const { t } = useT()
  return (
    <div className="space-y-3">
      {steps.length === 0 && <p className="py-4 text-center text-sm text-muted">{t('recipes.no_steps')}</p>}
      {steps.map((step, i) => (
        <div key={step._key} className="flex items-start gap-2">
          <span className="mt-2 flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-full bg-brand-100 text-xs font-bold text-brand-700">{i + 1}</span>
          <div className="min-w-0 flex-1">
            <Textarea
              rows={2} aria-label={`${t('recipes.tab_steps')} ${i + 1}`} placeholder={t('recipes.step_ph')} value={step.description}
              onChange={(e) => onChange(steps.map((s) => (s === step ? { ...s, description: e.target.value } : s)))}
            />
          </div>
          <IconButton icon={Trash2} tone="danger" label={`${t('common.delete')} ${i + 1}`} onClick={() => onChange(steps.filter((s) => s !== step))} />
        </div>
      ))}
      <Button variant="secondary" onClick={() => onChange([...steps, withKey({ description: '' })])}><Plus size={16} /> {t('recipes.add_step')}</Button>
    </div>
  )
}
