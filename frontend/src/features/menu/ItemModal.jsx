import { useEffect, useRef, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ImagePlus, X } from 'lucide-react'
import { createItem, deleteItemImage, updateItem, uploadItemImage } from '../../api/menu'
import Button from '../../components/Button'
import Checkbox from '../../components/Checkbox'
import FormModal from '../../components/FormModal'
import Input, { Select, Textarea } from '../../components/Input'
import ItemThumb from '../../components/ItemThumb'
import MoneyInput from '../../components/MoneyInput'
import { useT } from '../../i18n'
import { noToast } from '../../lib/noToast'
import { toast } from '../../lib/toast'
import { makeThumbnail } from '../../utils/imageThumb'

/** Shrinks the photo in the browser. `onChange` gets { blob, preview } for a new photo or { remove: true }. */
function ImagePicker({ currentUrl, value, onChange }) {
  const { t } = useT()
  const inputRef = useRef(null)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const preview = value?.preview
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview) }, [preview])
  const shown = value?.remove ? null : (preview ?? currentUrl)

  const pick = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setFailed(false)
    setBusy(true)
    try {
      const blob = await makeThumbnail(file)
      onChange({ blob, preview: URL.createObjectURL(blob) })
    } catch {
      setFailed(true)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-1">
      <p className="text-sm font-medium text-slate-700">{t('menu.image_opt')}</p>
      <div className="flex items-center gap-3">
        <ItemThumb src={shown} size={64} />
        <Button size="sm" variant="secondary" disabled={busy} onClick={() => inputRef.current.click()}>
          <ImagePlus size={14} /> {t(busy ? 'menu.image_processing' : 'menu.image_pick')}
        </Button>
        {shown && (
          <Button size="sm" variant="ghost" onClick={() => onChange({ remove: true })}><X size={14} /> {t('menu.image_remove')}</Button>
        )}
      </div>
      {failed && <p role="alert" className="text-xs text-red-600">{t('menu.image_err')}</p>}
      <input ref={inputRef} type="file" accept="image/*" className="hidden" onChange={pick} />
    </div>
  )
}

const toNumber = (value) => (value == null || value === '' ? '' : Number(value))

export default function ItemModal({ item, categories, categoryId, onClose }) {
  const { t } = useT()
  const qc = useQueryClient()
  const [form, setForm] = useState({
    name: item?.name ?? '',
    description: item?.description ?? '',
    price: toNumber(item?.price),
    wholesale_price: toNumber(item?.wholesale_price),
    category_id: item?.category_id ?? categoryId,
    is_available: item?.is_available ?? true,
  })
  const [image, setImage] = useState(null)
  const set = (key) => (value) => setForm({ ...form, [key]: value })
  const text = (key) => ({ value: form[key], onChange: (e) => set(key)(e.target.value) })

  const saveMut = useMutation({
    mutationFn: async () => {
      const body = {
        ...form,
        name: form.name.trim(),
        description: form.description.trim() || null,
        price: String(form.price),
        wholesale_price: form.wholesale_price === '' ? null : String(form.wholesale_price),
      }
      const { id } = item ? await updateItem(item.id, body) : await createItem(body)
      try {
        if (image?.blob) await uploadItemImage(id, image.blob)
        else if (image?.remove && item?.image_url) await deleteItemImage(id)
      } catch {
        // The dish itself is saved; keeping the form open would create it twice.
        toast.error(t('menu.image_not_saved'))
      }
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['items'] }); onClose() },
    onError: noToast,
  })

  return (
    <FormModal
      title={t(item ? 'menu.edit_item_modal' : 'menu.new_item_modal')}
      onClose={onClose} onSubmit={saveMut.mutate} mutation={saveMut} disabled={!form.name.trim() || form.price === ''}
    >
      <ImagePicker currentUrl={item?.image_url} value={image} onChange={setImage} />
      <Input label={t('common.name')} required maxLength={100} {...text('name')} />
      <Textarea label={t('common.desc_opt')} rows={2} {...text('description')} />
      <div className="grid gap-4 sm:grid-cols-2">
        <MoneyInput label={t('menu.price')} value={form.price} onValueChange={set('price')} required />
        <MoneyInput label={t('menu.wholesale_price_opt')} value={form.wholesale_price} onValueChange={set('wholesale_price')} placeholder={t('menu.wholesale_price_ph')} />
      </div>
      <Select label={t('common.category')} {...text('category_id')}>
        {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
      </Select>
      <Checkbox label={t('menu.avail_ordering')} checked={form.is_available} onChange={set('is_available')} />
    </FormModal>
  )
}
