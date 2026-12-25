import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Trash2 } from 'lucide-react'
import { deleteAboutTiktokQr, postAboutTiktokQr } from '../../api/about'
import Button from '../../components/Button'
import Card from '../../components/Card'
import { useConfirm } from '../../hooks/useConfirm'
import { useT } from '../../i18n'
import UploadButton from './UploadButton'

export default function TiktokQr({ url }) {
  const { t } = useT()
  const qc = useQueryClient()
  const confirm = useConfirm()
  const deleteMut = useMutation({
    mutationFn: deleteAboutTiktokQr, onSuccess: (about) => qc.setQueryData(['about-public'], about),
  })
  const remove = async () => {
    if (await confirm({ message: t('about_admin.delete_qr_confirm'), danger: true })) deleteMut.mutate()
  }
  return (
    <Card className="space-y-3 p-5">
      <h2 className="font-semibold text-slate-800">{t('about_admin.tiktok_qr')}</h2>
      <p className="text-sm text-muted">{t('about_admin.tiktok_qr_hint')}</p>
      {url && <img src={url} alt={t('about_admin.tiktok_qr')} className="max-h-52 rounded-lg border border-border object-contain p-2" />}
      <div className="flex flex-wrap gap-2">
        <UploadButton label={t('about_admin.upload_tiktok_qr')} accept="image/jpeg,image/png,image/webp,image/gif" send={postAboutTiktokQr} />
        {url && (
          <Button variant="ghost" className="text-red-600" onClick={remove} disabled={deleteMut.isPending}>
            <Trash2 size={16} /> {t('about_admin.remove_tiktok_qr')}
          </Button>
        )}
      </div>
    </Card>
  )
}
