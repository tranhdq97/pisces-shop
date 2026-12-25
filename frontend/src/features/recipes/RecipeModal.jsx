import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiErr } from '../../api/apiErr'
import { getInventoryItems } from '../../api/inventory'
import { updateItem } from '../../api/menu'
import { deleteRecipe, getRecipe, setRecipe } from '../../api/recipes'
import Button from '../../components/Button'
import Input, { Select } from '../../components/Input'
import Modal from '../../components/Modal'
import Notice from '../../components/Notice'
import Spinner from '../../components/Spinner'
import Tabs from '../../components/Tabs'
import { useAuth } from '../../hooks/useAuth'
import { useConfirm } from '../../hooks/useConfirm'
import { useT } from '../../i18n'
import { withKey } from '../../lib/keyed'
import { noToast } from '../../lib/noToast'
import IngredientsEditor from './IngredientsEditor'
import RecipeCost from './RecipeCost'
import RecipeView from './RecipeView'
import { isIncomplete, toLines, toSlots } from './slots'
import StepsEditor from './StepsEditor'

function RecipeForm({ item, recipe, onClose }) {
  const { t } = useT()
  const qc = useQueryClient()
  const confirm = useConfirm()
  const canEditMenu = useAuth().can('menu.edit') // difficulty and time belong to the dish itself
  const [tab, setTab] = useState('ingredients')
  const [slots, setSlots] = useState(() => toSlots(recipe.ingredients))
  const [steps, setSteps] = useState(() => recipe.steps.map((s) => withKey({ description: s.description })))
  const [complexity, setComplexity] = useState(item.prep_complexity ?? '')
  const [minutes, setMinutes] = useState(item.prep_minutes ?? '')
  const [showErrors, setShowErrors] = useState(false)
  const { data: stockItems = [] } = useQuery({ queryKey: ['inventory-items'], queryFn: getInventoryItems })

  const done = () => {
    for (const queryKey of [['recipe', item.id], ['recipe-cost', item.id], ['recipes-all'], ['items']]) {
      qc.invalidateQueries({ queryKey })
    }
    onClose()
  }
  const saveMut = useMutation({
    mutationFn: async () => {
      await setRecipe(item.id, {
        ingredients: toLines(slots),
        steps: steps.map((s) => ({ description: s.description.trim() })).filter((s) => s.description),
      })
      const prep = { prep_complexity: complexity || null, prep_minutes: minutes === '' ? null : Number(minutes) }
      const changed = prep.prep_complexity !== item.prep_complexity || prep.prep_minutes !== item.prep_minutes
      if (canEditMenu && changed) await updateItem(item.id, prep)
    },
    onSuccess: done,
    onError: noToast,
  })
  const clearMut = useMutation({ mutationFn: () => deleteRecipe(item.id), onSuccess: done })
  const clear = async () => {
    if (await confirm({ message: t('recipes.clear_confirm', { name: item.name }), danger: true })) clearMut.mutate()
  }
  const submit = (e) => {
    e.preventDefault()
    if (slots.some((s) => s.options.some(isIncomplete))) {
      setShowErrors(true)
      setTab('ingredients')
      return
    }
    saveMut.mutate()
  }
  const saved = recipe.ingredients.length + recipe.steps.length > 0
  const busy = saveMut.isPending || clearMut.isPending

  return (
    <form onSubmit={submit} className="space-y-4">
      <Tabs
        label={item.name} value={tab} onChange={setTab}
        tabs={[
          { id: 'ingredients', label: `${t('recipes.tab_ingredients')} (${slots.length})` },
          { id: 'steps', label: `${t('recipes.tab_steps')} (${steps.length})` },
          ...(canEditMenu ? [{ id: 'prep', label: t('recipes.tab_prep') }] : []),
          { id: 'cost', label: t('recipes.tab_cost') },
        ]}
      />
      {tab === 'ingredients' && <IngredientsEditor slots={slots} onChange={setSlots} stockItems={stockItems} showErrors={showErrors} />}
      {tab === 'steps' && <StepsEditor steps={steps} onChange={setSteps} />}
      {tab === 'prep' && (
        <div className="grid gap-4 sm:grid-cols-2">
          <Select label={t('recipes.prep_complexity')} value={complexity} onChange={(e) => setComplexity(e.target.value)}>
            <option value="">{t('recipes.select_complexity')}</option>
            {['easy', 'medium', 'hard'].map((c) => <option key={c} value={c}>{t(`recipes.complexity_${c}`)}</option>)}
          </Select>
          <Input label={t('recipes.prep_minutes')} type="number" inputMode="numeric" min="1" max="999" placeholder="15" value={minutes} onChange={(e) => setMinutes(e.target.value)} />
        </div>
      )}
      {tab === 'cost' && <RecipeCost menuItemId={item.id} />}

      <Notice tone="error">
        {(saveMut.error && apiErr(saveMut.error, t)) || (showErrors && slots.some((s) => s.options.some(isIncomplete)) && t('recipes.incomplete'))}
      </Notice>
      <div className="flex flex-wrap items-center gap-2 border-t border-border pt-4">
        {saved && <Button variant="ghost" className="text-red-600" onClick={clear} disabled={busy}>{t('recipes.clear_btn')}</Button>}
        <div className="ml-auto flex gap-2">
          <Button variant="ghost" onClick={onClose}>{t('common.cancel')}</Button>
          <Button type="submit" disabled={busy}>{saveMut.isPending ? t('common.saving') : t('common.save')}</Button>
        </div>
      </div>
    </form>
  )
}

export default function RecipeModal({ item, onClose }) {
  const { t } = useT()
  const canEdit = useAuth().can('recipe.edit')
  // The form copies the recipe once, so wait for a fresh one rather than starting from the cache.
  const { data: recipe, isFetchedAfterMount } = useQuery({
    queryKey: ['recipe', item.id], queryFn: () => getRecipe(item.id), staleTime: 0,
  })
  return (
    <Modal open onClose={onClose} title={t('recipes.modal_title', { name: item.name })} maxWidth="max-w-3xl">
      {!isFetchedAfterMount || !recipe ? <Spinner /> : canEdit ? (
        <RecipeForm item={item} recipe={recipe} onClose={onClose} />
      ) : (
        <div className="space-y-5">
          <RecipeView recipe={recipe} />
          <RecipeCost menuItemId={item.id} />
        </div>
      )}
    </Modal>
  )
}
