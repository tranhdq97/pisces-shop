import { apiErr } from '../api/apiErr'
import { useT } from '../i18n'
import Button from './Button'
import Modal from './Modal'
import Notice from './Notice'

/**
 * Dialog around one form: shows the mutation's error and a cancel/save footer.
 * `mutation` must have its own `onError: noToast`, so the error is not also raised as a toast.
 */
export default function FormModal({ title, onClose, onSubmit, mutation, submitLabel, disabled, maxWidth, children }) {
  const { t } = useT()
  return (
    <Modal open onClose={onClose} title={title} maxWidth={maxWidth}>
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); onSubmit() }}>
        {children}
        <Notice tone="error">{mutation.error && apiErr(mutation.error, t)}</Notice>
        <div className="flex justify-end gap-2 pt-1">
          <Button variant="ghost" onClick={onClose}>{t('common.cancel')}</Button>
          <Button type="submit" disabled={disabled || mutation.isPending}>
            {mutation.isPending ? t('common.saving') : (submitLabel ?? t('common.save'))}
          </Button>
        </div>
      </form>
    </Modal>
  )
}
