import { Link } from 'react-router'
import { GridMessage } from '@/components/console/grid-message'
import { KpiTile } from '@/components/console/kpi-tile'
import { Panel } from '@/components/console/panel'
import { Button } from '@/components/ui/button'
import { rupees, rupeesShort } from '@/lib/format'
import { PATHS } from '@/lib/paths'
import type { DirectoryRow } from '@/lib/types'
import { useArtistActivity } from '../queries'

const number = new Intl.NumberFormat('en-IN')

/** Tile values once loaded; undefined while loading, so each tile shows its skeleton. */
function figures(row: DirectoryRow | null) {
  return {
    rating: row?.rating_average == null ? '—' : `★ ${row.rating_average.toFixed(1)}`,
    reviews: `${number.format(row?.rating_count ?? 0)} ${row?.rating_count === 1 ? 'review' : 'reviews'}`,
    bookings: number.format(row?.bookings_total ?? 0),
    value: rupeesShort(row?.booking_value_30d ?? 0),
    valueExact: rupees(row?.booking_value_30d ?? 0),
    complaints: row?.open_complaints == null ? '—' : number.format(row.open_complaints),
  }
}

/**
 * Operations view of a live (approved or suspended) artist: the directory's figures for them, and their bookings
 * in the bookings list (searched by business name, the only artist filter the bookings API has).
 */
export function ArtistActivity({ artistId, name }: { artistId: string; name: string }) {
  const activity = useArtistActivity(artistId, name)
  const f = activity.isSuccess ? figures(activity.data) : undefined
  const bookingsHref = `${PATHS.bookings}?${new URLSearchParams({ q: name }).toString()}`
  return (
    <Panel className="mt-3.5 flex flex-col gap-3 p-3.5" aria-label="Activity">
      <div className="flex items-center gap-2">
        <h2 className="flex-1 text-[13px] font-bold">Activity</h2>
        <Button variant="outline" size="sm" render={<Link to={bookingsHref} />}>View bookings</Button>
      </div>
      {activity.isError
        ? <GridMessage state="error" onRetry={() => { void activity.refetch() }}>Couldn’t load this artist’s activity. {activity.error.message}</GridMessage>
        : (
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <KpiTile label="Rating" value={f?.rating} note={f?.reviews} />
            <KpiTile label="Completed bookings" value={f?.bookings} note="All time" />
            <KpiTile label="Booking value" value={f?.value} title={f?.valueExact} note="Completed, last 30 days" />
            <KpiTile label="Open complaints" value={f?.complaints} note={f && f.complaints === '—' ? 'Not tracked yet' : undefined} />
          </div>
        )}
    </Panel>
  )
}
