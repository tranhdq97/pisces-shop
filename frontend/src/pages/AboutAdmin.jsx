import { useQuery } from '@tanstack/react-query'
import { getAbout } from '../api/about'
import Spinner from '../components/Spinner'
import ContentForm from '../features/about/ContentForm'
import MediaSection from '../features/about/MediaSection'
import TiktokQr from '../features/about/TiktokQr'
import { usePageTitle } from '../hooks/usePageTitle'
import { useT } from '../i18n'

export default function AboutAdmin() {
  const { t } = useT()
  usePageTitle(t('about_admin.title'))
  const { data } = useQuery({ queryKey: ['about-public'], queryFn: getAbout })
  if (!data) return <Spinner />
  return (
    <div className="max-w-5xl space-y-6">
      <p className="max-w-3xl text-sm text-muted">{t('about_admin.blurb')}</p>
      <ContentForm about={data} />
      <TiktokQr url={data.tiktok_qr_url} />
      <p className="max-w-3xl text-sm text-muted">{t('about_admin.media_hint_upload')}</p>
      <MediaSection kind="image" media={data.media} />
      <MediaSection kind="video" media={data.media} />
    </div>
  )
}
