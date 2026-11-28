import { Accent } from '@/components/accent'
import { GridMessage } from '@/components/console/grid-message'
import { Panel } from '@/components/console/panel'
import { PanelFooter } from '@/components/console/panel-footer'
import { PageHeader } from '@/components/PageHeader'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { dateTime } from '@/lib/format'
import { BroadcastComposer } from './BroadcastComposer'
import { useBroadcasts } from './queries'
import type { AdminBroadcast } from './types'

const SEGMENT_LABEL: Record<string, string> = {
  all_users: 'Everyone',
  all_artists: 'All artists',
  all_customers: 'All customers',
}

/** Compose and send announcements, and look back on past sends. */
export function BroadcastsPage() {
  const history = useBroadcasts()
  const rows = history.data?.pages.flatMap((p) => p.items) ?? []

  return (
    <>
      <PageHeader
        title={<>Broadcasts <Accent>composer</Accent></>}
        subtitle="Compose an announcement, check exactly who it reaches, then send it to in-app inboxes and push."
      />

      <BroadcastComposer />

      <Panel className="flex flex-col">
        {history.isPending && <GridMessage state="loading" />}
        {history.isError && <GridMessage state="error" onRetry={() => { void history.refetch() }}>Couldn’t load past broadcasts. {history.error.message}</GridMessage>}
        {history.isSuccess && rows.length === 0 && <GridMessage state="empty">No broadcasts sent yet.</GridMessage>}
        {rows.length > 0 && (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>When</TableHead>
                <TableHead>Announcement</TableHead>
                <TableHead>Audience</TableHead>
                <TableHead>Reached</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((b) => <BroadcastRow key={b.id} row={b} />)}
            </TableBody>
          </Table>
        )}
        {history.isSuccess && rows.length > 0 && (
          <PanelFooter
            end={history.hasNextPage && (
              <Button variant="link" size="xs" onClick={() => { void history.fetchNextPage() }} disabled={history.isFetchingNextPage}>
                {history.isFetchingNextPage ? 'Loading…' : 'Load more'}
              </Button>
            )}
          >
            Showing {rows.length}{history.hasNextPage ? '+' : ''}
          </PanelFooter>
        )}
      </Panel>

    </>
  )
}

function BroadcastRow({ row: b }: { row: AdminBroadcast }) {
  const filterBits = Object.values(b.filters ?? {}).filter((v): v is string => typeof v === 'string' && v !== '')
  return (
    <TableRow>
      <TableCell className="whitespace-nowrap text-muted-foreground">{dateTime(b.created_at)}</TableCell>
      <TableCell>
        <span className="block font-medium">{b.title}</span>
        <span className="block max-w-[360px] truncate text-[12.5px] text-muted-foreground">{b.body}</span>
      </TableCell>
      <TableCell>
        <span className="block">{SEGMENT_LABEL[b.segment] ?? b.segment}</span>
        {filterBits.length > 0 && <span className="block text-[12px] text-muted-foreground">{filterBits.join(' · ')}</span>}
      </TableCell>
      <TableCell>
        {b.recipient_count} people · {b.push_count} with push
      </TableCell>
    </TableRow>
  )
}
