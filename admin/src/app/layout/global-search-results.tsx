import { Link } from 'react-router'
import { useArtistDirectory } from '@/features/artists/queries'
import { useBookings } from '@/features/bookings/queries'
import { customerName } from '@/features/bookings/status'
import { useCustomers } from '@/features/customers/queries'
import { artistPath, bookingPath, customerPath } from '@/lib/paths'
import { cn } from '@/lib/utils'
import { optionId } from './global-search-option-id'

/** Rows per group: the first page's top hits; the full lists sit one Enter away. */
const PER_GROUP = 5

interface Hit {
  key: string
  to: string
  title: string
  detail: string
}

interface GroupState {
  label: string
  hits: Hit[]
  pending: boolean
  error: boolean
}

interface ResultsProps {
  listId: string
  query: string
  /** Index of the highlighted option across every group (-1: none). */
  active: number
  onPick: () => void
}

/**
 * The top bar's grouped hits for one query: bookings (code, customer phone, artist), artists (business name) and
 * customers (name, phone, email), each from its own list endpoint. Mounted only while there is a query, so the three
 * searches never run for an empty box.
 */
export function GlobalSearchResults({ listId, query, active, onPick }: ResultsProps) {
  const bookings = useBookings({ status: null, q: query })
  const artists = useArtistDirectory({ status: 'all', q: query })
  const customers = useCustomers('all', query)

  const groups: GroupState[] = [
    {
      label: 'Bookings', pending: bookings.isPending, error: bookings.isError,
      hits: (bookings.data?.pages[0]?.items ?? []).slice(0, PER_GROUP).map((b) => ({
        key: b.id, to: bookingPath(b.id), title: b.code, detail: `${customerName(b.customer)} · ${b.artist.business_name}`,
      })),
    },
    {
      label: 'Artists', pending: artists.isPending, error: artists.isError,
      hits: (artists.data?.pages[0]?.items ?? []).slice(0, PER_GROUP).map((a) => ({
        key: a.id, to: artistPath(a.id), title: a.business_name, detail: [a.category, a.city].filter(Boolean).join(' · '),
      })),
    },
    {
      label: 'Customers', pending: customers.isPending, error: customers.isError,
      hits: (customers.data?.pages[0]?.items ?? []).slice(0, PER_GROUP).map((c) => ({
        key: c.id, to: customerPath(c.id), title: c.name, detail: c.phone,
      })),
    },
  ]

  let index = 0
  return (
    <div id={listId} role="listbox" aria-label="Search results" className="absolute top-[calc(100%+6px)] right-0 left-0 z-50 max-h-[420px] overflow-y-auto rounded-menu border border-line bg-card p-1.5 shadow-[0_12px_32px_rgba(182,77,117,0.16)]">
      {groups.map((g) => (
        <div key={g.label} role="group" aria-label={g.label} className="py-1">
          <div role="presentation" className="px-2.5 py-1 text-[11px] font-bold tracking-[0.06em] text-muted-foreground uppercase">{g.label}</div>
          {g.pending && <div role="presentation" className="px-2.5 py-1.5 text-[12.5px] text-muted-foreground">Searching…</div>}
          {g.error && <div role="presentation" className="px-2.5 py-1.5 text-[12.5px] text-destructive">Couldn’t search {g.label.toLowerCase()}.</div>}
          {!g.pending && !g.error && g.hits.length === 0 && <div role="presentation" className="px-2.5 py-1.5 text-[12.5px] text-muted-foreground">No matches</div>}
          {g.hits.map((h) => {
            const i = index++
            return (
              <Link
                key={h.key}
                id={optionId(listId, i)}
                role="option"
                aria-selected={i === active}
                tabIndex={-1}
                to={h.to}
                onClick={onPick}
                className={cn('flex flex-col rounded-item px-2.5 py-2 outline-none hover:bg-halo', i === active && 'bg-halo')}
              >
                <span className="text-[13px] font-semibold">{h.title}</span>
                {h.detail && <span className="text-[11.5px] text-muted-foreground">{h.detail}</span>}
              </Link>
            )
          })}
        </div>
      ))}
    </div>
  )
}
