import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { approveWorkEntry, deleteWorkEntry, getWorkEntries, rejectWorkEntry } from '../../api/payroll'
import { useConfirm } from '../../hooks/useConfirm'
import { useT } from '../../i18n'
import { invalidatePayroll, monthRange } from './payroll'

/** Shifts, leave and roster lines of one month, with the actions both tabs share. */
export function useWorkEntries(period) {
  const { t } = useT()
  const qc = useQueryClient()
  const confirm = useConfirm()
  const { from, to } = monthRange(period)
  const { data: entries = [], isLoading } = useQuery({
    queryKey: ['work-entries', period.year, period.month],
    queryFn: () => getWorkEntries({ date_from: from, date_to: to }),
  })

  const onSuccess = () => invalidatePayroll(qc)
  const approveMut = useMutation({ mutationFn: approveWorkEntry, onSuccess })
  const rejectMut = useMutation({ mutationFn: rejectWorkEntry, onSuccess })
  const deleteMut = useMutation({ mutationFn: deleteWorkEntry, onSuccess })

  return {
    entries,
    isLoading,
    busy: approveMut.isPending || rejectMut.isPending || deleteMut.isPending,
    approve: (entry) => approveMut.mutate(entry.id),
    reject: (entry) => rejectMut.mutate(entry.id),
    remove: async (entry) => {
      if (await confirm({ message: t('payroll.delete_entry_confirm'), danger: true })) deleteMut.mutate(entry.id)
    },
  }
}
