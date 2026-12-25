import { useState } from 'react'
import Input from '../../components/Input'
import ItemThumb from '../../components/ItemThumb'
import Stepper from '../../components/Stepper'
import { useT } from '../../i18n'
import { currency } from '../../lib/money'
import { searchable } from '../../lib/text'
import { cartQty, isCustomized, stockLimit, withQty } from './cart'
import IngredientPanel from './IngredientPanel'

const SELECTED = 'selected'

function ItemPrice({ item, priceTier }) {
  const { t } = useT()
  if (priceTier === 'wholesale' && item.wholesale_price != null) {
    return (
      <p className="text-xs">
        <span className="font-medium text-purple-700">{currency(item.wholesale_price)}</span>{' '}
        <span className="text-muted line-through">{currency(item.price)}</span>
      </p>
    )
  }
  return (
    <p className="text-xs text-muted">
      {currency(item.price)}
      {priceTier === 'wholesale' && <span className="text-amber-700"> ({t('orders.no_wholesale_price')})</span>}
    </p>
  )
}

function ItemRow({ item, cart, setCart, priceTier, held }) {
  const { t } = useT()
  const [customizing, setCustomizing] = useState(false)
  const qty = cartQty(cart, item.id)
  const limit = stockLimit(item, held)
  const soldOut = limit === 0
  const overLimit = limit != null && qty > limit

  let stockText = null
  if (item.off_menu) stockText = t('orders.item_off_menu')
  else if (soldOut) stockText = t('orders.sold_out_ingredients')
  else if (limit != null) stockText = t('orders.max_portions_stock', { n: limit })

  return (
    <li>
      <div className={`flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 ${overLimit ? 'bg-red-50' : ''}`}>
        <div className={`flex min-w-0 items-center gap-3 ${soldOut && qty === 0 ? 'opacity-60' : ''}`}>
          <ItemThumb src={item.image_url} alt="" size={40} />
          <div className="min-w-0">
            <p className="break-words text-sm text-slate-800">{item.name}</p>
            <ItemPrice item={item} priceTier={priceTier} />
            {stockText && (
              <p className={`text-xs ${overLimit ? 'font-medium text-red-700' : soldOut ? 'text-amber-700' : 'text-muted'}`}>
                {stockText}
              </p>
            )}
            {qty > 0 && !item.off_menu && (
              <button
                type="button"
                onClick={() => setCustomizing((open) => !open)}
                aria-expanded={customizing}
                className={`min-h-9 text-xs font-medium underline underline-offset-2 ${isCustomized(cart[item.id]) ? 'text-amber-700' : 'text-slate-600'}`}
              >
                {t(isCustomized(cart[item.id]) ? 'orders.ingredients_customized' : 'orders.ingredients_btn')}
              </button>
            )}
          </div>
        </div>
        <Stepper
          name={item.name}
          value={qty}
          onStep={(step) => setCart((c) => withQty(c, item.id, cartQty(c, item.id) + step))}
          canDecrease={qty > 0}
          canIncrease={limit == null || qty < limit}
        />
      </div>
      {customizing && qty > 0 && <IngredientPanel item={item} line={cart[item.id]} setCart={setCart} />}
    </li>
  )
}

/**
 * Menu picker. `held`: { [itemId]: qty } already reserved by the order being edited.
 * Typing in the search box looks through the whole menu, not just the open category.
 */
export default function ItemSelector({ categories, items, cart, setCart, priceTier, held = {}, startOnSelected = false }) {
  const { t } = useT()
  const [search, setSearch] = useState('')
  const [tab, setTab] = useState(startOnSelected ? SELECTED : null)

  const selected = items.filter((i) => cartQty(cart, i.id) > 0)
  const openTab = tab ?? categories[0]?.id
  const query = searchable(search.trim())
  let visible = items.filter((i) => i.category_id === openTab)
  if (openTab === SELECTED) visible = selected
  if (query) visible = items.filter((i) => searchable(i.name).includes(query))

  const tabs = [
    ...categories.map((c) => ({ id: c.id, name: c.name })),
    { id: SELECTED, name: t('orders.selected_items', { n: selected.length }) },
  ]

  return (
    <div className="space-y-2">
      <p className="text-sm font-medium text-slate-700">{t('orders.select_items')}</p>
      <Input
        type="search"
        aria-label={t('orders.search_items')}
        placeholder={t('orders.search_items')}
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        // Enter searches; it must not place the order.
        onKeyDown={(e) => { if (e.key === 'Enter') e.preventDefault() }}
      />
      {!query && (
        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {tabs.map((c) => (
            <button
              key={c.id}
              type="button"
              aria-pressed={openTab === c.id}
              onClick={() => setTab(c.id)}
              className={`min-h-11 flex-shrink-0 whitespace-nowrap rounded-full border px-4 text-sm font-medium transition-colors ${
                openTab === c.id
                  ? 'border-brand-600 bg-brand-600 text-white'
                  : 'border-border bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              {c.name}
            </button>
          ))}
        </div>
      )}
      <ul className="max-h-80 space-y-1 overflow-y-auto">
        {visible.map((item) => (
          <ItemRow key={item.id} item={item} cart={cart} setCart={setCart} priceTier={priceTier} held={held[item.id]} />
        ))}
        {visible.length === 0 && (
          <li className="py-6 text-center text-sm text-muted">
            {t(openTab === SELECTED && !query ? 'orders.err_items' : 'common.no_data')}
          </li>
        )}
      </ul>
    </div>
  )
}
