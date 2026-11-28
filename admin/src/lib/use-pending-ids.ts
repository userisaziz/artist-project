import { useMutationState, type MutationKey } from '@tanstack/react-query'

/**
 * The ids of rows with a mutation under `mutationKey` still in flight, so a list can disable just those rows rather
 * than every row while one decision is saving. The mutation's variables must carry the row's `id`.
 */
export function usePendingIds(mutationKey: MutationKey): Set<string | number> {
  const ids = useMutationState({
    filters: { mutationKey, status: 'pending' },
    select: (m) => (m.state.variables as { id?: unknown } | undefined)?.id,
  })
  return new Set(ids.filter((id): id is string | number => typeof id === 'string' || typeof id === 'number'))
}
