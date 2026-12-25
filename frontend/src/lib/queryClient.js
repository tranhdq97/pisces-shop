import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query'
import { toast } from './toast'

/** 4xx means the server understood and refused: asking again gives the same answer. */
const isClientError = (error) => {
  const status = error?.response?.status
  return status >= 400 && status < 500
}

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: (failures, error) => failures < 2 && !isClientError(error),
    },
  },
  // Nothing fails silently: mutations without their own onError, and failed background loads, raise a toast.
  mutationCache: new MutationCache({
    onError: (error, _vars, _ctx, mutation) => {
      if (!mutation.options.onError && !mutation.meta?.silent) toast.apiError(error)
    },
  }),
  queryCache: new QueryCache({
    onError: (error, query) => {
      if (error?.response?.status !== 401 && !query.meta?.silent) toast.apiError(error)
    },
  }),
})
