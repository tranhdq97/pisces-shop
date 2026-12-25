import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Pencil, Plus, ToggleLeft, ToggleRight, Trash2 } from 'lucide-react'
import {
  createCategory, deleteCategory, deleteItem, getCategories, getItems, setAvailability, updateCategory,
} from '../api/menu'
import Button from '../components/Button'
import FormModal from '../components/FormModal'
import IconButton from '../components/IconButton'
import Input from '../components/Input'
import ItemThumb from '../components/ItemThumb'
import Spinner from '../components/Spinner'
import Tabs from '../components/Tabs'
import ItemModal from '../features/menu/ItemModal'
import { useAuth } from '../hooks/useAuth'
import { useConfirm } from '../hooks/useConfirm'
import { usePageTitle } from '../hooks/usePageTitle'
import { useT } from '../i18n'
import { currency } from '../lib/money'
import { noToast } from '../lib/noToast'
import { searchable } from '../lib/text'

function CategoryModal({ category, onClose, onCreated }) {
  const { t } = useT()
  const qc = useQueryClient()
  const [name, setName] = useState(category?.name ?? '')
  const saveMut = useMutation({
    mutationFn: () => (category ? updateCategory(category.id, { name: name.trim() }) : createCategory({ name: name.trim() })),
    onSuccess: (saved) => {
      qc.invalidateQueries({ queryKey: ['categories'] })
      if (!category) onCreated(saved.id)
      onClose()
    },
    onError: noToast,
  })
  return (
    <FormModal
      title={t(category ? 'menu.edit_cat_modal' : 'menu.new_category')} maxWidth="max-w-md"
      onClose={onClose} onSubmit={saveMut.mutate} mutation={saveMut} disabled={!name.trim()}
    >
      <Input label={t('menu.cat_name')} value={name} onChange={(e) => setName(e.target.value)} required autoFocus maxLength={100} />
    </FormModal>
  )
}

function ItemCard({ item, canEdit, busy, onToggle, onEdit, onDelete }) {
  const { t } = useT()
  const ToggleIcon = item.is_available ? ToggleRight : ToggleLeft
  return (
    <article className={`flex flex-col gap-2 rounded-xl border border-border bg-card p-4 ${item.is_available ? '' : 'opacity-70'}`}>
      <div className="flex items-start gap-3">
        <ItemThumb src={item.image_url} size={56} />
        <div className="min-w-0 flex-1">
          <h3 className="break-words text-sm font-semibold text-slate-800">{item.name}</h3>
          <p className="font-bold text-brand-600">{currency(item.price)}</p>
          {item.wholesale_price != null && (
            <p className="text-xs font-medium text-purple-700">{t('menu.wholesale_short')}: {currency(item.wholesale_price)}</p>
          )}
        </div>
      </div>
      {item.description && <p className="line-clamp-2 text-xs text-muted">{item.description}</p>}
      <div className="mt-auto flex items-center">
        <button
          type="button" role="switch" aria-checked={item.is_available} disabled={!canEdit || busy} onClick={onToggle}
          className={`flex min-h-11 flex-1 items-center gap-2 text-sm font-medium ${item.is_available ? 'text-emerald-700' : 'text-muted'}`}
        >
          {canEdit && <ToggleIcon size={22} />}
          {t(item.is_available ? 'menu.available' : 'menu.unavailable')}
        </button>
        {canEdit && (
          <>
            <IconButton icon={Pencil} label={`${t('common.edit')} ${item.name}`} onClick={onEdit} />
            <IconButton icon={Trash2} tone="danger" label={`${t('common.delete')} ${item.name}`} onClick={onDelete} />
          </>
        )}
      </div>
    </article>
  )
}

export default function Menu() {
  const { t } = useT()
  usePageTitle(t('nav.menu'))
  const canEdit = useAuth().can('menu.edit')
  const qc = useQueryClient()
  const confirm = useConfirm()
  const [pickedId, setPickedId] = useState(null)
  const [search, setSearch] = useState('')
  const [dialog, setDialog] = useState(null) // { type: 'category' | 'item', record? }

  const { data: categories = [], isLoading: categoriesLoading } = useQuery({ queryKey: ['categories'], queryFn: getCategories })
  const { data: items = [], isLoading: itemsLoading } = useQuery({ queryKey: ['items'], queryFn: () => getItems() })

  const refreshItems = () => qc.invalidateQueries({ queryKey: ['items'] })
  const deleteCategoryMut = useMutation({
    mutationFn: deleteCategory, onSuccess: () => qc.invalidateQueries({ queryKey: ['categories'] }),
  })
  const deleteItemMut = useMutation({ mutationFn: deleteItem, onSuccess: refreshItems })
  const toggleMut = useMutation({ mutationFn: ({ id, available }) => setAvailability(id, available), onSuccess: refreshItems })

  if (categoriesLoading || itemsLoading) return <Spinner />

  const category = categories.find((c) => c.id === pickedId) ?? categories[0]
  const query = searchable(search.trim())
  const visible = items.filter((i) => (query ? searchable(i.name).includes(query) : i.category_id === category?.id))

  const removeCategory = async () => {
    if (await confirm({ message: t('menu.delete_cat_confirm', { name: category.name }), danger: true })) deleteCategoryMut.mutate(category.id)
  }
  const removeItem = async (item) => {
    if (await confirm({ message: t('menu.delete_item_confirm', { name: item.name }), danger: true })) deleteItemMut.mutate(item.id)
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="min-w-48 flex-1 sm:max-w-sm">
          <Input type="search" aria-label={t('orders.search_items')} placeholder={t('orders.search_items')} value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        {canEdit && (
          <>
            <Button variant="secondary" onClick={() => setDialog({ type: 'category' })}><Plus size={16} /> {t('menu.new_category')}</Button>
            <Button disabled={!category} onClick={() => setDialog({ type: 'item' })}><Plus size={16} /> {t('menu.add_item')}</Button>
          </>
        )}
      </div>

      {!category && <p className="py-16 text-center text-sm text-muted">{t(canEdit ? 'menu.no_cats_for_items' : 'menu.no_categories')}</p>}
      {category && !query && (
        <>
          <Tabs
            label={t('menu.categories')} value={category.id} onChange={setPickedId}
            tabs={categories.map((c) => ({ id: c.id, label: c.name }))}
          />
          <div className="flex items-center">
            <p className="flex-1 text-sm text-muted">{t('menu.items_count', { n: visible.length })}</p>
            {canEdit && (
              <>
                <IconButton icon={Pencil} label={`${t('common.edit')} ${category.name}`} onClick={() => setDialog({ type: 'category', record: category })} />
                <IconButton icon={Trash2} tone="danger" label={`${t('common.delete')} ${category.name}`} onClick={removeCategory} />
              </>
            )}
          </div>
        </>
      )}
      {category && visible.length === 0 && (
        <p className="py-16 text-center text-sm text-muted">{t(query ? 'common.no_data' : 'menu.no_items')}</p>
      )}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {visible.map((item) => (
          <ItemCard
            key={item.id} item={item} canEdit={canEdit}
            busy={toggleMut.isPending && toggleMut.variables.id === item.id}
            onToggle={() => toggleMut.mutate({ id: item.id, available: !item.is_available })}
            onEdit={() => setDialog({ type: 'item', record: item })}
            onDelete={() => removeItem(item)}
          />
        ))}
      </div>

      {dialog?.type === 'category' && <CategoryModal category={dialog.record} onClose={() => setDialog(null)} onCreated={setPickedId} />}
      {dialog?.type === 'item' && (
        <ItemModal item={dialog.record} categories={categories} categoryId={category?.id} onClose={() => setDialog(null)} />
      )}
    </div>
  )
}
