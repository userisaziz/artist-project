import { useState, type ReactNode } from 'react'
import { Accent } from '@/components/accent'
import { GridMessage } from '@/components/console/grid-message'
import { KpiTile } from '@/components/console/kpi-tile'
import { Panel } from '@/components/console/panel'
import { useAuth } from '@/lib/auth-context'
import { rupees, rupeesShort } from '@/lib/format'
import { trend } from '@/lib/trend'
import { MD_UP, useMediaQuery } from '@/lib/use-media-query'
import type { AdminOverview } from '@/lib/types'
import { OverviewFilters } from './OverviewFilters'
import { useOverview } from './queries'
import { useOverviewFilters } from './use-overview-filters'
import { WeeklyBookingsChart } from './WeeklyBookingsChart'

const count = new Intl.NumberFormat('en-IN')

function greeting(hour: number) {
  if (hour < 12) return 'Good morning'
  if (hour < 17) return 'Good afternoon'
  return 'Good evening'
}

/** The console's landing page: the chosen period at a glance and who is waiting for review. */
interface OverviewPageProps {
  /** The verification queue preview, supplied by the route from the artists feature. */
  queuePanel: ReactNode
}

export function OverviewPage({ queuePanel }: OverviewPageProps) {
  const { user } = useAuth()
  const { filters } = useOverviewFilters()
  const overview = useOverview(filters)
  const o = overview.data
  const roomy = useMediaQuery(MD_UP)
  const [hour] = useState(() => new Date().getHours()) // fixed for the visit, so re-renders don't flip the greeting

  return (
    <div className="flex flex-col">
      {/* the top bar has no room for the filters on a phone, so they open the page instead */}
      {!roomy && <div className="mb-3.5 flex flex-wrap gap-2"><OverviewFilters /></div>}
      <h1 className="text-[26.5px] leading-none font-semibold tracking-[-0.025em]">
        {greeting(hour)}, <Accent>{user?.first_name ?? 'there'}</Accent>
      </h1>
      {o && (
        <p className="mt-1.5 text-[13px] text-muted-foreground">
          {count.format(o.pending_artists)} {o.pending_artists === 1 ? 'artist is' : 'artists are'} waiting for verification and {count.format(o.awaiting_artist)} {o.awaiting_artist === 1 ? 'request is' : 'requests are'} waiting for an artist.
        </p>
      )}
      {overview.isError && (
        <Panel className="mt-3">
          <GridMessage state="error" onRetry={() => { void overview.refetch() }}>Couldn’t load the overview. {overview.error.message}</GridMessage>
        </Panel>
      )}

      <Kpis overview={o} error={overview.isError} />

      <div className="mt-3.5 grid gap-3.5 lg:grid-cols-[1.4fr_1fr]">
        <WeeklyBookingsChart weeks={o?.bookings_by_week} />
        {queuePanel}
      </div>
    </div>
  )
}

function Kpis({ overview: o, error }: { overview: AdminOverview | undefined; error: boolean }) {
  const gross = o ? trend(o.gross_paise, o.gross_paise_previous) : { tone: 'muted' as const }
  const bookings = o ? trend(o.bookings, o.bookings_previous) : { tone: 'muted' as const }
  return (
    <div className="mt-5 grid grid-cols-2 gap-3.5 lg:grid-cols-4">
      <KpiTile size="lg" label="Gross bookings" value={o && rupeesShort(o.gross_paise)} title={o && rupees(o.gross_paise)} note={gross.note} tone={gross.tone} error={error} />
      <KpiTile size="lg" label="Bookings" value={o && count.format(o.bookings)} note={bookings.note} tone={bookings.tone} error={error} />
      <KpiTile size="lg" label="New artists" value={o && count.format(o.new_artists)} note={o && `${count.format(o.pending_artists)} pending review`} tone="warn" error={error} />
      <KpiTile size="lg" highlighted label="Awaiting artist" value={o && count.format(o.awaiting_artist)} note="Requests not yet answered" tone="alert" error={error} />
    </div>
  )
}
