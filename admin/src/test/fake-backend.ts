import type { AdminBooking, AdminCategory, AdminKyc, AdminOverview, AdminReview, ArtistDetail, CustomServiceItem, Photo, ServiceTemplate, User } from '@/lib/types'
import { API_URL } from '@/lib/api'
import type { AdminBroadcast, BroadcastFilters, BroadcastPreviewOut, BroadcastSegment } from '@/features/broadcasts/types'
import type { AdminNotification } from '@/features/notifications/types'

// A tiny in-memory backend behind fetch: just enough of the API contract for these flows.
export const ADMIN: User = { id: 'u-admin', phone: '+919845000001', roles: ['admin'], active_role: null, first_name: 'Neha', last_name: 'Menon', email: null }

const CITIES = ['Bangalore', 'Mumbai', 'Delhi NCR', 'Hyderabad', 'Chennai', 'Pune']

/** Deterministic audience counts so previews and the confirm dialog always read the same. */
function audienceFor(segment: BroadcastSegment, _filters: BroadcastFilters): BroadcastPreviewOut {
  if (segment === 'all_customers') return { recipients: 0, with_push: 0 }
  return segment === 'all_artists' ? { recipients: 1, with_push: 1 } : { recipients: 2, with_push: 1 }
}

// Generated Aadhaar number (not a real person's): 234123412346, so the masked form ends 2346.
export const KYC: AdminKyc = {
  aadhaar_masked: '•••• •••• 2346',
  front_url: 'https://fake.storage/private/artists/u-1/aadhaar/front.jpg?expires_at=1',
  back_url: 'https://fake.storage/private/artists/u-1/aadhaar/back.jpg?expires_at=1',
}

/** A service priced as one package (the default); per-unit services override these three. */
export const PACKAGE = { pricing_unit: 'package', quantity_unit: null, min_quantity: 1, duration_per_unit: false } as const

export function artist(overrides: Partial<ArtistDetail> = {}): ArtistDetail {
  return {
    id: 'a-1', status: 'pending', business_name: 'Ayesha Mehendi Art', city: 'Bangalore', bio: null, photo_url: null,
    area_id: 7, locality: 'Indiranagar', pincode: '560038', address_line: null, latitude: null, longitude: null, experience_years: null, languages: [],
    categories: [{ id: 1, slug: 'mehendi', name: 'Mehendi' }],
    services: [{ id: 's-1', category_id: 1, subcategory_id: 1, template_id: null, name: 'Bridal Classic', price_paise: 550000, duration_minutes: 180, ...PACKAGE, description: null, status: 'approved', rejection_reason: null }],
    photos: [], kyc: KYC, rejection_reason: null, submitted_at: '2026-10-10T09:41:00Z', reviewed_at: null,
    owner: { id: 'u-1', phone: '+919845011111', first_name: 'Ayesha', last_name: null, email: null },
    ...overrides,
  }
}

export const photo = (id: string): Photo => ({
  id, key: `artists/u-1/portfolio/${id}.jpg`, width: 1200, height: 1500,
  thumb_url: `https://fake.storage/${id}-thumb.jpg`, card_url: `https://fake.storage/${id}-card.jpg`, full_url: `https://fake.storage/${id}.jpg`,
})

export const category = (overrides: Partial<AdminCategory> & Pick<AdminCategory, 'id' | 'name'>): AdminCategory => ({
  slug: overrides.name.toLowerCase(), sort_order: 0, status: 'active', parent_id: null,
  artist_count: 0, service_count: 0, child_count: 0, template_count: 0, fulfilment: null, default_unit: null, field_schema: [], ...overrides,
})

export function customService(overrides: Partial<CustomServiceItem> = {}): CustomServiceItem {
  return {
    id: 'cs-1', artist_id: 'a-1', business_name: 'Ayesha Mehendi Art', category: { id: 1, name: 'Mehendi' }, subcategory: { id: 2, name: 'Bridal' },
    name: 'Glitter mehendi', price_paise: 150000, duration_minutes: 60, description: 'Gold glitter accents', included_items: [], addons: [], ...PACKAGE, status: 'pending',
    rejection_reason: null, created_at: '2026-10-12T09:00:00Z', ...overrides,
  }
}

// ₹5,500 service + ₹99 fee = ₹5,599; 30% deposit ₹1,680, balance ₹3,919; 10% commission ₹550, so the artist earns ₹4,950.
export function booking(overrides: Partial<AdminBooking> = {}): AdminBooking {
  const b: AdminBooking = {
    id: 'b-1', code: 'BK-7F3K2Q', status: 'requested', start_at: '2026-10-20T05:30:00Z', end_at: '2026-10-20T08:30:00Z',
    address: '12 Residency Road, Bangalore', note: 'Gate code 4512', service_id: 's-1', service_name: 'Bridal Classic', duration_minutes: 180,
    quantity: 1, quantity_unit: null, answers: [], addons: [], review: null, reschedule: null, reschedule_declined_reason: null,
    artist: { id: 'a-1', business_name: 'Ayesha Mehendi Art', photo_url: null, city: 'Bangalore' },
    customer: { id: 'u-9', first_name: 'Priya', last_name: 'Rao', phone: '+919845022222' },
    subtotal_paise: 550000, platform_fee_paise: 9900, total_paise: 559900, deposit_paise: 168000, balance_paise: 391900,
    commission_paise: 55000, artist_earning_paise: 495000, deposit_paid_at: '2026-10-17T04:12:00Z', expires_at: '2026-10-17T07:11:00Z',
    responded_at: null, cancelled_at: null, completed_at: null,
    decline_reason: null, cancel_reason: null, cancelled_by: null, refund_due: null, created_at: '2026-10-17T04:11:00Z', ...overrides,
  }
  // A single-item booking unless the test passes its own items: the one item mirrors the legacy fields.
  return {
    ...b,
    items: overrides.items ?? [{
      id: `${b.id}-i1`, service_id: b.service_id, service_name: b.service_name, duration_minutes: b.duration_minutes,
      unit_price_paise: Math.round((b.subtotal_paise - b.addons.reduce((sum, a) => sum + a.line_paise, 0)) / b.quantity), quantity: b.quantity, quantity_unit: b.quantity_unit,
      addons: b.addons, answers: b.answers, line_paise: b.subtotal_paise,
    }],
  }
}

// Bridal Classic ₹5,500 + Glitter ₹1,000, then 40 guest hands at ₹150 = ₹6,000 + Haldi kit ₹500: ₹13,000 subtotal + ₹99 fee.
export function multiItemBooking(overrides: Partial<AdminBooking> = {}): AdminBooking {
  return booking({
    id: 'b-m', code: 'BK-M2XQ8R', service_name: 'Bridal Classic + 1 more', duration_minutes: 300,
    answers: [{ key: 'occasion', label: 'Occasion', value: 'Wedding', unit: null }],
    addons: [
      { name: 'Glitter', unit_price_paise: 20000, per_person: true, guests: 5, line_paise: 100000 },
      { name: 'Haldi kit', unit_price_paise: 50000, per_person: false, guests: 1, line_paise: 50000 },
    ],
    subtotal_paise: 1300000, total_paise: 1309900, deposit_paise: 393000, balance_paise: 916900, commission_paise: 130000, artist_earning_paise: 1170000,
    items: [
      {
        id: 'b-m-i1', service_id: 's-1', service_name: 'Bridal Classic', duration_minutes: 180, unit_price_paise: 550000, quantity: 1, quantity_unit: null,
        addons: [{ name: 'Glitter', unit_price_paise: 20000, per_person: true, guests: 5, line_paise: 100000 }],
        answers: [{ key: 'occasion', label: 'Occasion', value: 'Wedding', unit: null }], line_paise: 650000,
      },
      {
        id: 'b-m-i2', service_id: 's-2', service_name: 'Guest Mehendi', duration_minutes: 120, unit_price_paise: 15000, quantity: 40, quantity_unit: 'person',
        addons: [{ name: 'Haldi kit', unit_price_paise: 50000, per_person: false, guests: 1, line_paise: 50000 }],
        answers: [{ key: 'design', label: 'Design', value: 'Arabic', unit: null }], line_paise: 650000,
      },
    ],
    ...overrides,
  })
}

export function review(overrides: Partial<AdminReview> = {}): AdminReview {
  return {
    id: 'r-1', rating: 2, text: 'Half the flowers were missing and the stage was set up two hours late.', reviewer_name: 'Priya R.',
    service_name: 'Bridal Classic', created_at: '2026-10-14T09:00:00Z', reply: 'We are sorry, the supplier let us down.', replied_at: '2026-10-15T09:00:00Z',
    status: 'flagged', flag: 'artist_report', report_reason: 'This customer never booked this service', moderator_note: null, moderated_at: null,
    artist: { id: 'a-1', business_name: 'Ayesha Mehendi Art' }, customer: { id: 'u-9', name: 'Priya Rao', phone: '+919845022222' },
    booking: { id: 'b-1', code: 'BK-7F3K2Q', service_name: 'Bridal Classic' }, ...overrides,
  }
}

export const OVERVIEW: AdminOverview = {
  period_days: 30, gross_paise: 426000000, gross_paise_previous: 379000000, bookings: 1284, bookings_previous: 1188,
  completed: 902, cancelled: 22, new_artists: 86, awaiting_artist: 42, cities: ['Bangalore', 'Mumbai'],
  pending_artists: 1, pending_custom_services: 0, flagged_reviews: 3,
  bookings_by_week: Array.from({ length: 12 }, (_, i) => ({ week_start: new Date(Date.UTC(2026, 6, 27 + 7 * i)).toISOString().slice(0, 10), count: 10 + i })),
}

/** How POST /auth/refresh misbehaves: a dropped connection, or an HTTP status (401, 429, 503...). */
export type RefreshFailure = 'network' | number

export interface Db {
  categories: AdminCategory[]; templates: ServiceTemplate[]; customServices: CustomServiceItem[]; artist: ArtistDetail
  bookings: AdminBooking[]; reviews: AdminReview[]; notifications: AdminNotification[]; broadcasts: AdminBroadcast[]; overview: AdminOverview; me: User
  /** The httpOnly `ac_refresh` cookie the browser holds for /api/v1/auth (null: none). JS in the app never sees it. */
  refreshCookie: string | null
  /** When set, /auth/refresh fails this way instead of reading the cookie. */
  refreshFailure: RefreshFailure | null
  /** When set, /auth/refresh waits for this promise before answering (to observe the restoring state; one that never settles is a silent server). */
  holdRefresh: Promise<void> | null
  /** When true, POST /auth/logout drops the connection. */
  logoutFails: boolean
  /** When true, every non-auth endpoint answers 401 (the access token was revoked or expired). */
  accessRevoked: boolean
  /** Ad-hoc handlers by path (exact, else without the query string), checked before the built-in routes. A promise holds the answer. */
  overrides: Record<string, () => Response | Promise<Response>>
}

/** One request as the server saw it; `calls` keeps the {method, path, body} shape the flows assert on. */
export interface FakeRequest { method: string; path: string; body: unknown; headers: Record<string, string>; credentials: RequestCredentials | undefined }

export let db: Db
export let calls: { method: string; path: string; body: unknown }[]
export let requests: FakeRequest[]

export const json = (status: number, body?: unknown) =>
  new Response(body === undefined ? null : JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

const AUTH_ERROR = { code: 'auth_error', message: 'Not signed in' }

/** The cookie contract: X-Session-Transport + credentials: 'include' → HttpOnly cookie set, refresh_token null in the body. */
function authRoute(req: FakeRequest): Response | null {
  const usesCookie = req.credentials === 'include' && ['cookie', 'cookie-session'].includes(req.headers['x-session-transport'])
  const pair = (user: User) => ({ access_token: 'access', refresh_token: usesCookie ? null : 'refresh', token_type: 'bearer', user })
  if (req.method !== 'POST') return null
  if (req.path === '/auth/otp/request') return json(204)
  if (req.path === '/auth/otp/verify') {
    if (usesCookie) db.refreshCookie = 'refresh-1'
    return json(200, pair(db.me))
  }
  if (req.path === '/auth/refresh') {
    if (typeof db.refreshFailure === 'number') return json(db.refreshFailure, { code: 'unavailable', message: 'Try again later' })
    if (!usesCookie || !db.refreshCookie || req.body !== undefined) return json(401, AUTH_ERROR)
    return json(200, pair(db.me))
  }
  if (req.path === '/auth/logout') {
    if (req.credentials === 'include') db.refreshCookie = null
    return json(204)
  }
  return null
}

function route(method: string, path: string, body: any): Response {
  if (method === 'GET' && path === '/users/me') return json(200, db.me)
  if (method === 'GET' && path === '/admin/categories') return json(200, db.categories)
  if (method === 'POST' && path === '/admin/categories') {
    const created: AdminCategory = { id: db.categories.length + 1, slug: body.name.toLowerCase(), name: body.name, sort_order: db.categories.length, status: body.status, parent_id: body.parent_id ?? null, artist_count: 0, service_count: 0, child_count: 0, template_count: 0, fulfilment: body.fulfilment ?? null, default_unit: body.default_unit ?? null, field_schema: body.field_schema ?? [] }
    db.categories = db.categories.map((c) => (c.id === created.parent_id ? { ...c, child_count: c.child_count + 1 } : c))
    db.categories.push(created)
    return json(201, created)
  }
  if (method === 'PATCH' && path.startsWith('/admin/categories/')) {
    const id = Number(path.split('/').pop())
    db.categories = db.categories.map((c) => (c.id === id ? { ...c, ...body } : c))
    return json(200, db.categories.find((c) => c.id === id))
  }
  if (method === 'GET' && path.startsWith('/admin/service-templates?')) {
    const sub = Number(new URLSearchParams(path.split('?')[1]).get('subcategory_id'))
    return json(200, db.templates.filter((t) => t.subcategory_id === sub))
  }
  if (method === 'POST' && path === '/admin/service-templates') {
    const created: ServiceTemplate = { id: 100 + db.templates.length, subcategory_id: body.subcategory_id, name: body.name, description: body.description, sort_order: db.templates.length, is_active: body.is_active, artist_count: 0 }
    db.templates.push(created)
    return json(201, created)
  }
  if (method === 'GET' && path.startsWith('/admin/custom-services?')) {
    const status = new URLSearchParams(path.split('?')[1]).get('status')
    return json(200, { items: db.customServices.filter((s) => s.status === status), next_cursor: null })
  }
  const decided = path.match(/^\/admin\/custom-services\/([^/]+)\/(approve|reject)$/)
  if (method === 'POST' && decided) {
    const [, id, action] = decided
    const item = db.customServices.find((s) => s.id === id)
    if (!item) return json(404, { code: 'not_found', message: 'Custom service not found' })
    const next = { ...item, status: action === 'approve' ? 'approved' : 'rejected', rejection_reason: action === 'reject' ? body.reason : null } as CustomServiceItem
    db.customServices = db.customServices.map((s) => (s.id === id ? next : s))
    return json(200, next)
  }
  if (method === 'GET' && path.startsWith('/admin/artists?')) {
    const status = new URLSearchParams(path.split('?')[1]).get('status')
    const a = db.artist
    const items = a.status === status ? [{ ...a, categories: a.categories.map((c) => c.name), service_count: a.services.length, photo_count: a.photos.length }] : []
    return json(200, { items, next_cursor: null })
  }
  if (method === 'GET' && path === `/admin/artists/${db.artist.id}`) return json(200, db.artist)
  if (method === 'POST' && path === `/admin/artists/${db.artist.id}/approve`) {
    db.artist = { ...db.artist, status: 'approved', reviewed_at: '2026-10-10T10:00:00Z' }
    return json(200, db.artist)
  }
  if (method === 'POST' && path === `/admin/artists/${db.artist.id}/reject`) {
    db.artist = { ...db.artist, status: 'rejected', rejection_reason: body.reason }
    return json(200, db.artist)
  }
  // Portfolio moderation: answers with the artist's updated detail, like GET /admin/artists/{id}.
  const removedPhoto = path.match(new RegExp(`^/admin/artists/${db.artist.id}/photos/([^/]+)$`))
  if (method === 'DELETE' && removedPhoto) {
    if (!db.artist.photos.some((p) => p.id === removedPhoto[1])) return json(404, { code: 'not_found', message: 'Photo not found' })
    db.artist = { ...db.artist, photos: db.artist.photos.filter((p) => p.id !== removedPhoto[1]) }
    return json(200, db.artist)
  }
  if (method === 'POST' && path === `/admin/artists/${db.artist.id}/kyc/reveal`) {
    return db.artist.kyc ? json(200, { aadhaar_number: '234123412346' }) : json(404, { code: 'not_found', message: 'No Aadhaar on file' })
  }
  if (method === 'GET' && path.split('?')[0] === '/admin/overview') return json(200, db.overview)
  if (method === 'GET' && path.startsWith('/admin/bookings?')) {
    const query = new URLSearchParams(path.split('?')[1])
    const status = query.get('status')
    const q = query.get('q')?.toLowerCase()
    const limit = Number(query.get('limit') ?? 20)
    const start = Number(query.get('cursor') ?? 0)
    const matches = db.bookings.filter((b) =>
      (!status || b.status === status) &&
      (!q || [b.code, b.customer.phone, b.artist.business_name].some((field) => field.toLowerCase().includes(q))))
    const end = start + limit
    return json(200, { items: matches.slice(start, end), next_cursor: end < matches.length ? String(end) : null })
  }
  const bookingPath = path.match(/^\/admin\/bookings\/([^/]+)(\/cancel)?$/)
  if (bookingPath) {
    const [, id, cancel] = bookingPath
    const found = db.bookings.find((b) => b.id === id)
    if (!found) return json(404, { code: 'not_found', message: 'Booking not found' })
    if (method === 'GET' && !cancel) return json(200, found)
    if (method === 'POST' && cancel) {
      if (found.status !== 'requested' && found.status !== 'confirmed') return json(409, { code: 'conflict', message: `This booking is already ${found.status}` })
      const next: AdminBooking = { ...found, status: 'cancelled', cancel_reason: body.reason, cancelled_by: 'admin', refund_due: true, cancelled_at: '2026-10-17T05:00:00Z' }
      db.bookings = db.bookings.map((b) => (b.id === id ? next : b))
      return json(200, next)
    }
  }
  if (method === 'GET' && path.startsWith('/admin/reviews?')) {
    const query = new URLSearchParams(path.split('?')[1])
    const limit = Number(query.get('limit') ?? 20)
    const start = Number(query.get('cursor') ?? 0)
    const matches = db.reviews.filter((r) => r.status === query.get('status'))
    const end = start + limit
    return json(200, { items: matches.slice(start, end), next_cursor: end < matches.length ? String(end) : null })
  }
  const decision = path.match(/^\/admin\/reviews\/([^/]+)\/decision$/)
  if (method === 'POST' && decision) {
    const found = db.reviews.find((r) => r.id === decision[1])
    if (!found) return json(404, { code: 'not_found', message: 'Review not found' })
    if (found.status === 'removed') return json(409, { code: 'conflict', message: 'This review was removed' })
    const status = ({ publish: 'published', hide: 'hidden', remove: 'removed' } as const)[body.decision as 'publish' | 'hide' | 'remove']
    const next: AdminReview = { ...found, status, flag: status === 'published' ? null : found.flag, moderator_note: body.note ?? null, moderated_at: '2026-10-17T06:00:00Z' }
    db.reviews = db.reviews.map((r) => (r.id === found.id ? next : r))
    return json(200, next)
  }
  // The admin's own inbox (backend app/notification): newest first, one page.
  if (method === 'GET' && path === '/notifications') return json(200, { items: db.notifications, next_cursor: null })
  if (method === 'GET' && path === '/notifications/unread-count') return json(200, { count: db.notifications.filter((n) => !n.read_at).length })
  if (method === 'POST' && path === '/notifications/read') {
    const ids = (body as { ids: string[] | null }).ids
    db.notifications = db.notifications.map((n) => (ids === null || ids.includes(n.id) ? { ...n, read_at: n.read_at ?? '2026-10-21T12:00:00Z' } : n))
    return json(204)
  }
  // Live cities for the broadcast composer's city filter (the public catalog endpoint).
  if (method === 'GET' && path === '/cities') return json(200, CITIES)
  // Admin broadcasts (backend app/notification/admin_router.py).
  if (method === 'POST' && path === '/admin/broadcasts/preview') {
    const { segment, filters } = body as { segment: BroadcastSegment; filters: BroadcastFilters }
    return json(200, audienceFor(segment, filters))
  }
  if (method === 'POST' && path === '/admin/broadcasts') {
    const input = body as { segment: BroadcastSegment; filters: BroadcastFilters; title: string; body: string; link: string | null }
    const counts = audienceFor(input.segment, input.filters)
    if (counts.recipients === 0) return json(422, { code: 'validation_error', message: 'This audience has no recipients' })
    const row: AdminBroadcast = {
      id: `bc-${db.broadcasts.length + 1}`, title: input.title, body: input.body, link: input.link ?? null,
      segment: input.segment, filters: input.filters, recipient_count: counts.recipients, push_count: counts.with_push,
      created_at: '2026-10-31T09:00:00Z',
    }
    db.broadcasts = [row, ...db.broadcasts]
    return json(201, { id: row.id, recipients: counts.recipients, with_push: counts.with_push })
  }
  if (method === 'GET' && path === '/admin/broadcasts') return json(200, { items: db.broadcasts, next_cursor: null })
  return json(404, { code: 'not_found', message: `No fake route for ${method} ${path}` })
}

const headersOf = (init: RequestInit): Record<string, string> =>
  Object.fromEntries(Object.entries((init.headers ?? {}) as Record<string, string>).map(([k, v]) => [k.toLowerCase(), v]))

/** A browser drops an in-flight fetch the moment its signal aborts; the fake must too, or timeouts look like success. */
const aborted = (signal: AbortSignal): Promise<never> =>
  new Promise((_, reject) => signal.addEventListener('abort', () => reject(signal.reason), { once: true }))

/** Fresh fake data, and a fetch stub that routes every request to it. Call from beforeEach. */
export function installFakeBackend(): void {
  db = {
    categories: [], templates: [], customServices: [], artist: artist(), bookings: [], reviews: [], notifications: [], broadcasts: [], overview: OVERVIEW, me: ADMIN,
    refreshCookie: null, refreshFailure: null, holdRefresh: null, logoutFails: false, accessRevoked: false, overrides: {},
  }
  calls = []
  requests = []
  vi.stubGlobal('fetch', vi.fn((url: string, init: RequestInit = {}) => {
    const path = url.slice(API_URL.length)
    const method = init.method ?? 'GET'
    const body = init.body ? JSON.parse(String(init.body)) : undefined
    const req: FakeRequest = { method, path, body, headers: headersOf(init), credentials: init.credentials }
    calls.push({ method, path, body })
    requests.push(req)
    const handle = async (): Promise<Response> => {
      if (path === '/auth/refresh') {
        if (db.holdRefresh) await db.holdRefresh
        if (db.refreshFailure === 'network') throw new TypeError('Failed to fetch')
      }
      if (path === '/auth/logout' && db.logoutFails) throw new TypeError('Failed to fetch')
      const override = db.overrides[path] ?? db.overrides[path.split('?')[0]]
      if (override) return override()
      if (db.accessRevoked && !path.startsWith('/auth/')) return json(401, AUTH_ERROR)
      return authRoute(req) ?? route(method, path, body)
    }
    // The race starts before any waiting, so a signal aborted during a hold drops the request too.
    return init.signal ? Promise.race([handle(), aborted(init.signal)]) : handle()
  }))
}
