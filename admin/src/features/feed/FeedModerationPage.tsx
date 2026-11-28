import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { toast } from 'sonner'
import { FilterChips, type Chip } from '@/components/FilterChips'
import { PageHeader } from '@/components/PageHeader'
import { CellLabel } from '@/components/console/cell-label'
import { GridHeader } from '@/components/console/grid-header'
import { GridMessage } from '@/components/console/grid-message'
import { GridRow } from '@/components/console/grid-row'
import { KpiTile } from '@/components/console/kpi-tile'
import { Panel } from '@/components/console/panel'
import { PanelFooter } from '@/components/console/panel-footer'
import { PanelToolbar } from '@/components/console/panel-toolbar'
import { Button } from '@/components/ui/button'
import { dateTime } from '@/lib/format'
import { toastError } from '@/lib/notify'
import { usePendingIds } from '@/lib/use-pending-ids'
import { ModeratePostDialog, type Takedown } from './ModeratePostDialog'
import { PostStatusPill } from './PostStatusPill'
import { feedAdminKeys, useAdminPosts, useFeedSummary, usePostAction } from './queries'
import type { AdminPost, Decision, FeedView } from './types'

const COLUMNS = '2.6fr .8fr .6fr .6fr .9fr 2fr'
const VIEWS: FeedView[] = ['all', 'featured', 'reported', 'hidden']
const VIEW_LABEL: Record<FeedView, string> = { all: 'All', featured: 'Featured', reported: 'Reported', hidden: 'Hidden' }
const number = new Intl.NumberFormat('en-IN')
const isView = (value: string | null): value is FeedView => VIEWS.includes(value as FeedView)

/** Design "Feed": moderate posts and articles, clear reports, and feature posts at the top of For you. */
export function FeedModerationPage() {
  const [params, setParams] = useSearchParams()
  const raw = params.get('view')
  const view = isView(raw) ? raw : 'all'
  const posts = useAdminPosts(view)
  const summaryQuery = useFeedSummary()
  const summary = summaryQuery.data
  const action = usePostAction()
  const pendingIds = usePendingIds(feedAdminKeys.action)
  const [confirming, setConfirming] = useState<{ post: AdminPost; decision: Takedown } | null>(null)
  const slotsFull = !!summary && summary.counts.featured >= summary.featured_slots
  const rows = posts.data?.pages.flatMap((p) => p.items) ?? []
  const chips: Chip<FeedView>[] = VIEWS.map((v) => ({ value: v, label: summary ? `${VIEW_LABEL[v]} ${number.format(summary.counts[v])}` : VIEW_LABEL[v] }))

  const run = async (post: AdminPost, a: Parameters<typeof action.mutate>[0]['action'], done: string) => {
    try {
      await action.mutateAsync({ id: post.id, action: a })
      toast.success(done)
      return true
    } catch (e) {
      toastError(e)
      return false
    }
  }
  const takeDown = async (note: string | null) => {
    if (!confirming) return
    const { post, decision } = confirming
    // The dialog stays open (and busy) until the server answers; a failure leaves it open to try again.
    if (await run(post, { kind: 'moderate', decision, note: note ?? undefined }, decision === 'hide' ? 'Post hidden' : 'Post removed')) setConfirming(null)
  }
  const moderate = (post: AdminPost, decision: Decision) => {
    if (decision === 'keep') void run(post, { kind: 'moderate', decision }, 'Kept live, reports cleared')
    else setConfirming({ post, decision })
  }

  return (
    <>
      <PageHeader title="Feed" subtitle="Posts and articles from artists. Moderate, and feature what customers see first." />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiTile label="Posts this week" value={summary && number.format(summary.posts_7d)} error={summaryQuery.isError} />
        <KpiTile label="Reported" value={summary && number.format(summary.counts.reported)} note="Open reports" tone={summary?.counts.reported ? 'alert' : 'muted'} error={summaryQuery.isError} />
        <KpiTile label="Featured slots" value={summary && `${summary.counts.featured} / ${summary.featured_slots}`} note="Top of For you" error={summaryQuery.isError} />
        <KpiTile label="Hidden" value={summary && number.format(summary.counts.hidden)} note="Taken down by moderators" error={summaryQuery.isError} />
      </div>
      <Panel className="flex flex-col">
        <PanelToolbar>
          <FilterChips chips={chips} value={view} onChange={(next) => setParams(next === 'all' ? {} : { view: next })} />
        </PanelToolbar>
        <GridHeader columns={COLUMNS} labels={['Post', 'Type', 'Likes', 'Reports', 'Status', '']} />
        {posts.isPending && <GridMessage state="loading" />}
        {posts.isError && !posts.data && <GridMessage state="error" onRetry={() => { void posts.refetch() }}>Couldn’t load posts. {posts.error.message}</GridMessage>}
        {posts.isSuccess && rows.length === 0 && <GridMessage state="empty">No posts here.</GridMessage>}
        {rows.map((p) => {
          const busy = pendingIds.has(p.id)
          return (
          <GridRow key={p.id} columns={COLUMNS}>
            <div className="flex min-w-0 items-center gap-2.5">
              {(p.cover_url ?? p.photos[0]?.url) && <img src={p.cover_url ?? p.photos[0]?.url} alt="" className="size-10 shrink-0 rounded-lg object-cover" />}
              <div className="min-w-0">
                <div className="truncate font-bold">{p.title ?? p.text ?? p.excerpt}</div>
                <div className="truncate text-[11.5px] text-muted-foreground">{p.artist.business_name} · {dateTime(p.created_at)}</div>
              </div>
            </div>
            <span className="capitalize">{p.kind === 'article' ? 'Article' : 'Photos'}</span>
            <span className="tabular-nums"><CellLabel>Likes</CellLabel>{number.format(p.like_count)}</span>
            <span className="tabular-nums"><CellLabel>Reports</CellLabel>{p.report_count}</span>
            <span><PostStatusPill post={p} /></span>
            <span className="flex flex-wrap justify-end gap-1">
              {p.moderation === 'live' && (
                <Button
                  variant="ghost"
                  size="xs"
                  disabled={busy || (!p.featured && slotsFull)}
                  title={!p.featured && slotsFull ? `All ${summary?.featured_slots ?? 0} featured slots are taken: unfeature a post first` : undefined}
                  onClick={() => { void run(p, { kind: 'feature', on: !p.featured }, p.featured ? 'No longer featured' : 'Featured at the top of For you') }}
                >
                  {p.featured ? 'Unfeature' : 'Feature'}
                </Button>
              )}
              {(p.report_count > 0 || p.moderation === 'hidden') && <Button variant="ghost" size="xs" disabled={busy} onClick={() => moderate(p, 'keep')}>Keep</Button>}
              {p.moderation === 'live' && <Button variant="ghost" size="xs" disabled={busy} onClick={() => moderate(p, 'hide')}>Hide</Button>}
              {p.moderation !== 'removed' && <Button variant="ghost" size="xs" className="text-destructive" disabled={busy} onClick={() => moderate(p, 'remove')}>Remove</Button>}
            </span>
          </GridRow>
          )
        })}
        {posts.isSuccess && rows.length > 0 && (
          <PanelFooter
            end={posts.hasNextPage && (
              <Button variant="link" size="xs" onClick={() => { void posts.fetchNextPage() }} disabled={posts.isFetchingNextPage}>
                {posts.isFetchingNextPage ? 'Loading…' : 'Load more'}
              </Button>
            )}
          >
            Showing {number.format(rows.length)}{posts.hasNextPage ? '+' : ''}
          </PanelFooter>
        )}
      </Panel>
      <ModeratePostDialog
        post={confirming?.post ?? null}
        decision={confirming?.decision ?? 'hide'}
        pending={!!confirming && pendingIds.has(confirming.post.id)}
        onClose={() => setConfirming(null)}
        onConfirm={(note) => { void takeDown(note) }}
      />
    </>
  )
}
