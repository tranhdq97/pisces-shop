import { useCallback, useState } from 'react'
import { ConfirmContext } from '../hooks/useConfirm'
import { useT } from '../i18n'
import Button from './Button'
import Modal from './Modal'

export default function ConfirmProvider({ children }) {
  const { t } = useT()
  const [request, setRequest] = useState(null)

  const confirm = useCallback(
    (options) => new Promise((resolve) => setRequest({ ...options, resolve })),
    [],
  )

  const answer = (value) => {
    request.resolve(value)
    setRequest(null)
  }

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      <Modal
        open={!!request}
        onClose={() => answer(false)}
        title={request?.title ?? t('common.confirm')}
        maxWidth="max-w-md"
        alwaysCenter
      >
        <p className="mb-6 whitespace-pre-line text-sm leading-relaxed text-slate-700">{request?.message}</p>
        <div className="flex justify-end gap-3">
          <Button variant="ghost" onClick={() => answer(false)}>{t('common.cancel')}</Button>
          <Button variant={request?.danger ? 'danger' : 'primary'} onClick={() => answer(true)}>
            {request?.confirmLabel ?? t(request?.danger ? 'common.delete' : 'common.confirm')}
          </Button>
        </div>
      </Modal>
    </ConfirmContext.Provider>
  )
}
