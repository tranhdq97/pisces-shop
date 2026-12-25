import { createContext, useContext } from 'react'

export const ConfirmContext = createContext(null)

/**
 * `const confirm = useConfirm()`, then
 * `if (await confirm({ message, danger: true })) mutation.mutate(id)`.
 * Options: { title?, message, confirmLabel?, danger? }. Escape and the backdrop answer "no".
 */
export const useConfirm = () => useContext(ConfirmContext)
