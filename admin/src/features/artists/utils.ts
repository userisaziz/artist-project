import { artistPath } from '@/lib/paths'

/** Where an artist link was followed from, so the review page's breadcrumb leads back there. */
export type ReviewOrigin = 'queue' | 'directory'

export const reviewPath = (id: string, from: ReviewOrigin): string => `${artistPath(id)}?from=${from}`
