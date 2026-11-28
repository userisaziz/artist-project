import { z } from 'zod'
import type { BroadcastFilters, BroadcastSegment } from './types'

/** Backend app/notification/schemas.py BroadcastIn limits. */
export const TITLE_MAX = 120
export const MESSAGE_MAX = 300
const LINK_MAX = 200
/** A broadcast's link must be an in-app path (`/x`), never an absolute URL. Mirrors the backend rule. */
const LINK_PATTERN = /^\/(?:[^/]|$)/

export type ArtistStatus = 'approved' | 'pending' | 'draft'

export const composerSchema = z.object({
  segment: z.enum(['all_users', 'all_artists', 'all_customers']),
  city: z.string(),
  status: z.enum(['approved', 'pending', 'draft']),
  categoryId: z.string(),
  joinedFrom: z.string(),
  joinedTo: z.string(),
  title: z.string().trim().min(1, 'Add a title').max(TITLE_MAX),
  message: z.string().trim().min(1, 'Write the message').max(MESSAGE_MAX),
  link: z.string().trim().max(LINK_MAX).refine((v) => v === '' || LINK_PATTERN.test(v), 'Link must be an in-app path starting with /'),
}).refine((v) => !v.joinedFrom || !v.joinedTo || v.joinedFrom <= v.joinedTo, {
  path: ['joinedTo'],
  message: 'Pick a date on or after “Signed up from”',
})

export type ComposerValues = z.infer<typeof composerSchema>

export const EMPTY_COMPOSER: ComposerValues = {
  segment: 'all_users', city: '', status: 'approved', categoryId: '', joinedFrom: '', joinedTo: '', title: '', message: '', link: '',
}

/** The signup range, ISO dates, compared as strings: valid when either end is open or from ≤ to. */
export const rangeIsValid = (from: string, to: string) => !from || !to || from <= to

/** The audience part of the form, as the API's filters. Artist-only filters drop out for an all-customers send. */
export function audienceOf(v: Pick<ComposerValues, 'segment' | 'city' | 'status' | 'categoryId' | 'joinedFrom' | 'joinedTo'>): { segment: BroadcastSegment; filters: BroadcastFilters } {
  const artists = v.segment !== 'all_customers'
  return {
    segment: v.segment,
    filters: {
      city: artists && v.city ? v.city : null,
      artist_status: artists ? v.status : null,
      category_id: artists && v.categoryId ? Number(v.categoryId) : null,
      joined_from: v.joinedFrom || null,
      joined_to: v.joinedTo || null,
    },
  }
}
