import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ChevronLeft, ChevronRight, Trash2 } from 'lucide-react'
import { deleteAboutMedia, patchAboutMedia, postAboutMedia } from '../../api/about'
import Card from '../../components/Card'
import IconButton from '../../components/IconButton'
import Input from '../../components/Input'
import { useConfirm } from '../../hooks/useConfirm'
import { useT } from '../../i18n'
import UploadButton from './UploadButton'

const KEY = ['about-public']
const KINDS = {
  image: { title: 'about_admin.row_images', upload: 'about_admin.upload_images', empty: 'about_admin.empty_images', accept: 'image/jpeg,image/png,image/webp,image/gif' },
  video: { title: 'about_admin.row_videos', upload: 'about_admin.upload_videos', empty: 'about_admin.empty_videos', accept: 'video/mp4,video/webm,video/quicktime,.mkv' },
}

/** Photos or videos on the public page. Every change here is saved straight away. */
export default function MediaSection({ kind, media }) {
  const { t } = useT()
  const qc = useQueryClient()
  const confirm = useConfirm()
  const text = KINDS[kind]
  const rows = media.filter((m) => m.media_type === kind)

  const saveMut = useMutation({
    // The API replaces caption and position together, so always send the whole list.
    mutationFn: (next) => patchAboutMedia(next.map((m, i) => ({ id: m.id, caption: m.caption?.trim() || null, sort_order: i }))),
    onSuccess: (about) => qc.setQueryData(KEY, about),
  })
  const deleteMut = useMutation({ mutationFn: deleteAboutMedia, onSuccess: () => qc.invalidateQueries({ queryKey: KEY }) })
  const busy = saveMut.isPending || deleteMut.isPending

  const move = (index, step) => {
    const next = [...rows]
    ;[next[index], next[index + step]] = [next[index + step], next[index]]
    saveMut.mutate(next)
  }
  const setCaption = (row, caption) => {
    if (caption.trim() !== (row.caption ?? '')) saveMut.mutate(rows.map((m) => (m.id === row.id ? { ...m, caption } : m)))
  }
  const remove = async (row) => {
    if (await confirm({ message: t('about_admin.delete_media_confirm'), danger: true })) deleteMut.mutate(row.id)
  }

  return (
    <Card className="space-y-4 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-semibold text-slate-800">{t(text.title)}</h2>
        <UploadButton label={t(text.upload)} accept={text.accept} multiple send={postAboutMedia} />
      </div>
      {rows.length === 0 ? <p className="py-6 text-center text-sm text-muted">{t(text.empty)}</p> : (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {rows.map((row, i) => (
            <li key={row.id} className="flex flex-col gap-2 rounded-xl border border-border p-3">
              <div className="flex h-48 items-center justify-center overflow-hidden rounded-lg bg-slate-100">
                {kind === 'image'
                  ? <img src={row.url} alt={row.caption ?? ''} loading="lazy" className="max-h-full max-w-full object-contain" />
                  : <video src={row.url} controls muted playsInline preload="metadata" className="max-h-full max-w-full" />}
              </div>
              <Input
                aria-label={t('about_admin.caption')} placeholder={t('about_admin.caption')} maxLength={2000}
                defaultValue={row.caption ?? ''} onBlur={(e) => setCaption(row, e.target.value)}
              />
              <div className="flex items-center justify-between">
                <IconButton icon={ChevronLeft} label={t('about_admin.move_left')} disabled={busy || i === 0} onClick={() => move(i, -1)} />
                <IconButton icon={Trash2} tone="danger" label={t('common.delete')} disabled={busy} onClick={() => remove(row)} />
                <IconButton icon={ChevronRight} label={t('about_admin.move_right')} disabled={busy || i === rows.length - 1} onClick={() => move(i, 1)} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}
