import { useRef } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Upload } from 'lucide-react'
import Button from '../../components/Button'
import { useT } from '../../i18n'

/** Picks files and sends them one after another with `send(formData)`. */
export default function UploadButton({ label, accept, multiple = false, send }) {
  const { t } = useT()
  const qc = useQueryClient()
  const inputRef = useRef(null)
  const uploadMut = useMutation({
    mutationFn: async (files) => {
      for (const file of files) {
        const body = new FormData()
        body.append('file', file)
        await send(body)
      }
    },
    // Also after a failure: files before the failing one are already on the server.
    onSettled: () => qc.invalidateQueries({ queryKey: ['about-public'] }),
  })
  const pick = (e) => {
    const files = [...e.target.files] // copy first: clearing the input empties the list
    e.target.value = ''
    if (files.length) uploadMut.mutate(files)
  }
  return (
    <>
      <input ref={inputRef} type="file" accept={accept} multiple={multiple} className="hidden" onChange={pick} />
      <Button variant="secondary" onClick={() => inputRef.current.click()} disabled={uploadMut.isPending}>
        <Upload size={16} /> {uploadMut.isPending ? t('about_admin.uploading') : label}
      </Button>
    </>
  )
}
