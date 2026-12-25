import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { CheckCircle2, ChefHat, Circle } from 'lucide-react'
import { getCategories, getItems } from '../api/menu'
import { getRecipes } from '../api/recipes'
import Badge from '../components/Badge'
import Button from '../components/Button'
import Input from '../components/Input'
import Spinner from '../components/Spinner'
import Table from '../components/Table'
import Tabs from '../components/Tabs'
import RecipeModal from '../features/recipes/RecipeModal'
import { useAuth } from '../hooks/useAuth'
import { usePageTitle } from '../hooks/usePageTitle'
import { useT } from '../i18n'
import { searchable } from '../lib/text'

const ALL = 'all'
const COMPLEXITY_COLOR = { easy: 'green', medium: 'yellow', hard: 'red' }

export default function Recipes() {
  const { t } = useT()
  usePageTitle(t('recipes.title'))
  const canEdit = useAuth().can('recipe.edit')
  const [categoryId, setCategoryId] = useState(ALL)
  const [search, setSearch] = useState('')
  const [open, setOpen] = useState(null) // menu item

  const { data: items = [], isLoading } = useQuery({ queryKey: ['items'], queryFn: () => getItems() })
  const { data: categories = [] } = useQuery({ queryKey: ['categories'], queryFn: getCategories })
  const { data: recipes = [], isLoading: recipesLoading } = useQuery({ queryKey: ['recipes-all'], queryFn: getRecipes })
  if (isLoading || recipesLoading) return <Spinner />

  const withRecipe = new Set(recipes.map((r) => r.menu_item_id))
  const categoryName = Object.fromEntries(categories.map((c) => [c.id, c.name]))
  const query = searchable(search.trim())
  const visible = items
    .filter((i) => (categoryId === ALL || i.category_id === categoryId) && searchable(i.name).includes(query))
    .sort((a, b) => a.name.localeCompare(b.name, 'vi'))
  const missing = items.filter((i) => !withRecipe.has(i.id)).length

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="w-full sm:w-64">
          <Input type="search" aria-label={t('orders.search_items')} placeholder={t('orders.search_items')} value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        {missing > 0 && <p className="text-sm text-amber-800">{t('recipes.missing_count', { n: missing })}</p>}
      </div>
      <Tabs
        label={t('common.category')} value={categoryId} onChange={setCategoryId}
        tabs={[
          { id: ALL, label: `${t('dash.all_categories')} (${items.length})` },
          ...categories.map((c) => ({ id: c.id, label: `${c.name} (${items.filter((i) => i.category_id === c.id).length})` })),
        ]}
      />
      <Table
        rows={visible}
        emptyText={t('recipes.no_items')}
        columns={[
          { key: 'name', label: t('common.name'), wrap: true, render: (i) => <span className="font-medium">{i.name}</span> },
          { key: 'category', label: t('common.category'), render: (i) => categoryName[i.category_id] ?? '—' },
          {
            key: 'status', label: t('recipes.col_recipe'),
            render: (i) => (withRecipe.has(i.id) ? (
              <span className="inline-flex items-center gap-1.5 text-emerald-700"><CheckCircle2 size={16} /> {t('recipes.has_recipe')}</span>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-muted"><Circle size={16} /> {t('recipes.none')}</span>
            )),
          },
          {
            key: 'prep', label: t('recipes.prep_complexity'),
            render: (i) => (i.prep_complexity || i.prep_minutes ? (
              <span className="inline-flex items-center gap-2">
                {i.prep_complexity && <Badge color={COMPLEXITY_COLOR[i.prep_complexity]}>{t(`recipes.complexity_${i.prep_complexity}`)}</Badge>}
                {i.prep_minutes && <span className="text-xs text-muted">{t('recipes.minutes', { n: i.prep_minutes })}</span>}
              </span>
            ) : '—'),
          },
          {
            key: 'actions', label: '', align: 'right',
            render: (i) => (
              <Button size="sm" variant="secondary" onClick={() => setOpen(i)}>
                <ChefHat size={14} /> {t(canEdit ? 'recipes.edit_btn' : 'recipes.view_btn')}
              </Button>
            ),
          },
        ]}
      />
      {open && <RecipeModal item={open} onClose={() => setOpen(null)} />}
    </div>
  )
}
