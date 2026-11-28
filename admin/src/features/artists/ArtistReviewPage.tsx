import { useState, type ReactNode } from 'react'
import { Link, useParams, useSearchParams } from 'react-router'
import { RotateCw } from 'lucide-react'
import { toast } from 'sonner'
import { InitialsAvatar } from '@/components/console/initials-avatar'
import { Panel } from '@/components/console/panel'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { RejectReasonDialog } from '@/components/RejectReasonDialog'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ApiError } from '@/lib/api'
import { dateTime } from '@/lib/format'
import { toastError } from '@/lib/notify'
import { PATHS } from '@/lib/paths'
import { ArtistActivity } from './components/artist-activity'
import type { AdminCategory, ArtistDetail, Photo } from '@/lib/types'
import { IdentityPanel } from './components/identity-panel'
import { KycChecklist } from './components/kyc-checklist'
import { PortfolioGrid } from './components/portfolio-grid'
import { RemovePhotoDialog } from './components/remove-photo-dialog'
import { RequirementsCard } from './components/requirements-card'
import { ServicesList } from './components/services-list'
import type { Viewing } from './components/viewing'
import { useArtist, useRemovePhoto, useReviewArtist, useSuspension } from './queries'
import { ARTIST_STATUS } from './status'

/** The design's KYC review: checklist, the evidence in tabs, and the decision column. */
interface ArtistReviewPageProps {
  /** The catalog, supplied by the route from the categories feature, to name each service's place. */
  categories: AdminCategory[] | undefined
}

export function ArtistReviewPage({ categories }: ArtistReviewPageProps) {
  const { id = '' } = useParams()
  const [params] = useSearchParams()
  const artist = useArtist(id)
  const review = useReviewArtist(id)
  const suspension = useSuspension(id)
  const removePhoto = useRemovePhoto(id)
  const [removing, setRemoving] = useState<Photo | null>(null)
  const [rejecting, setRejecting] = useState(false)
  const [suspending, setSuspending] = useState(false)
  const [confirming, setConfirming] = useState<'approve' | 'reinstate' | null>(null)
  const [viewing, setViewing] = useState<Viewing | null>(null)

  if (artist.isPending) return <Skeleton className="h-96 w-full rounded-2xl" />
  if (artist.isError) {
    const notFound = artist.error instanceof ApiError && artist.error.code === 'not_found'
    return (
      <div role="alert" className="py-20 text-center">
        <p className="font-medium">{notFound ? 'Artist not found' : 'Couldn’t load this artist'}</p>
        <div className="mt-3 flex justify-center gap-2">
          {!notFound && <Button variant="outline" onClick={() => { void artist.refetch() }}><RotateCw aria-hidden /> Retry</Button>}
          <Button variant="link" render={<Link to={PATHS.artists} />}>Back to Verification</Button>
        </div>
      </div>
    )
  }

  const a = artist.data
  const byId = new Map(categories?.map((c) => [c.id, c]))
  // "Makeup › Bridal"; rows from before subcategories point straight at a top-level category.
  const placeOf = (subId: number) => {
    const c: AdminCategory | undefined = byId.get(subId)
    const parent = c?.parent_id != null ? byId.get(c.parent_id) : undefined
    return c ? (parent ? `${parent.name} › ${c.name}` : c.name) : '—'
  }
  const back = backLink(params.get('from'), a.status)
  const owner = [a.owner.first_name, a.owner.last_name].filter(Boolean).join(' ') || 'No name yet'

  const decide = async (decision: { action: 'approve' } | { action: 'reject'; reason: string }) => {
    try {
      await review.mutateAsync(decision)
      toast.success(decision.action === 'approve' ? `${a.business_name} is approved and live` : `${a.business_name} was sent back with your note`)
      setRejecting(false)
      setConfirming(null)
    } catch (e) {
      toastError(e)
    }
  }

  const changeSuspension = async (change: { action: 'suspend'; reason: string } | { action: 'reinstate' }) => {
    try {
      await suspension.mutateAsync(change)
      toast.success(change.action === 'suspend' ? `${a.business_name} is suspended` : `${a.business_name} is reinstated and live again`)
      setSuspending(false)
      setConfirming(null)
    } catch (e) {
      toastError(e)
    }
  }

  const confirmRemove = async (reason: string | null) => {
    if (!removing) return
    try {
      await removePhoto.mutateAsync({ photoId: removing.id, reason })
      toast.success(`Photo removed from ${a.business_name}’s portfolio`)
      setRemoving(null)
    } catch (e) {
      toastError(e)
    }
  }

  return (
    <div className="flex flex-col">
      <nav aria-label="Breadcrumb" className="text-[12.5px] text-muted-foreground">
        <Link to={back.to} className="font-semibold text-primary hover:text-primary-hover">{back.label}</Link> › {a.business_name}
      </nav>

      <div className="mt-3 flex items-center gap-3.5">
        <InitialsAvatar name={a.business_name} photoUrl={a.photo_url} size={64} />
        <div className="min-w-0 flex-1">
          <h1 className="text-[23.4px] leading-none font-semibold tracking-[-0.025em]">{a.business_name}</h1>
          <p className="mt-1 text-[12.5px] text-muted-foreground">
            {[owner, a.categories.map((c) => c.name).join(', '), a.city, `Submitted ${dateTime(a.submitted_at)}`].filter(Boolean).join(' · ')}
          </p>
        </div>
        <Badge variant={ARTIST_STATUS[a.status].tone} className="px-3 py-[5px] text-xs">{ARTIST_STATUS[a.status].label}</Badge>
      </div>

      {a.status === 'suspended' && (
        <div className="mt-4 rounded-xl bg-danger-soft p-3.5 text-[13px] text-destructive">
          <span className="font-semibold">Suspended:</span> hidden from clients and can’t take new bookings until reinstated.
        </div>
      )}

      {a.status === 'rejected' && a.rejection_reason && (
        <div className="mt-4 rounded-xl bg-danger-soft p-3.5 text-[13px] text-destructive">
          <span className="font-semibold">Sent back:</span> {a.rejection_reason}
        </div>
      )}

      <div className="mt-4 grid gap-3.5 lg:grid-cols-[250px_1fr_280px]">
        <KycChecklist artist={a} />

        <Panel className="p-3.5">
          <Tabs defaultValue="identity">
            <TabsList variant="segment" aria-label="Evidence">
              <TabsTrigger value="identity">Aadhaar</TabsTrigger>
              <TabsTrigger value="portfolio">Portfolio ({a.photos.length})</TabsTrigger>
              <TabsTrigger value="services">Services ({a.services.length})</TabsTrigger>
            </TabsList>
            <TabsContent value="identity" className="mt-3 flex">
              <IdentityPanel key={a.id} artistId={a.id} kyc={a.kyc} onView={setViewing} onExpired={() => { void artist.refetch() }} />
            </TabsContent>
            <TabsContent value="portfolio" className="mt-3"><PortfolioGrid photos={a.photos} onView={setViewing} onRemove={setRemoving} /></TabsContent>
            <TabsContent value="services" className="mt-3"><ServicesList services={a.services} placeOf={placeOf} /></TabsContent>
          </Tabs>
        </Panel>

        <DecisionColumn
          artist={a}
          owner={owner}
          pending={review.isPending || suspension.isPending}
          onApprove={() => setConfirming('approve')}
          onReject={() => setRejecting(true)}
          onSuspend={() => setSuspending(true)}
          onReinstate={() => setConfirming('reinstate')}
        />
      </div>
      {(a.status === 'approved' || a.status === 'suspended') && (
        <>
          <ArtistActivity artistId={a.id} name={a.business_name} />
          <RequirementsCard artistId={a.id} name={a.business_name} />
        </>
      )}

      <ConfirmDialog
        open={confirming === 'approve'}
        title={`Approve and publish ${a.business_name}?`}
        action={{ label: 'Approve & publish', pending: review.isPending, disabled: a.kyc === null, onConfirm: () => { void decide({ action: 'approve' }) } }}
        onClose={() => setConfirming(null)}
      >
        {a.kyc === null
          ? <span className="font-semibold text-destructive">No Aadhaar on file. An artist can’t be approved without identity proof — reject with a note asking them to add their Aadhaar.</span>
          : 'Their profile and services go live to every customer straight away, and they can start taking bookings.'}
        {!hasLocation(a) && <span className="mt-2 block font-semibold text-destructive">Their location (area and pincode) is missing, so customers nearby won’t find them.</span>}
      </ConfirmDialog>

      <ConfirmDialog
        open={confirming === 'reinstate'}
        title={`Reinstate ${a.business_name}?`}
        action={{ label: 'Reinstate', pending: suspension.isPending, onConfirm: () => { void changeSuspension({ action: 'reinstate' }) } }}
        onClose={() => setConfirming(null)}
      >
        Their profile is shown to customers again and they can take new bookings.
      </ConfirmDialog>

      <RejectReasonDialog
        open={rejecting}
        title={`Send ${a.business_name} back?`}
        description="The artist sees this note in the app and can fix their profile and resubmit."
        placeholder="e.g. Portfolio photos are blurry — please add clear daylight shots of finished work."
        pending={review.isPending}
        onClose={() => setRejecting(false)}
        onSubmit={(reason) => { void decide({ action: 'reject', reason }) }}
      />

      <RejectReasonDialog
        open={suspending}
        title={`Suspend ${a.business_name}?`}
        description="Their profile is hidden and they can’t take new bookings until reinstated. Existing bookings stay as they are."
        placeholder="e.g. Three customers reported no-shows this month."
        label="Reason"
        submitLabel="Suspend"
        dismissLabel="Keep live"
        requiredMessage="Add a reason for suspending."
        pending={suspension.isPending}
        onClose={() => setSuspending(false)}
        onSubmit={(reason) => { void changeSuspension({ action: 'suspend', reason }) }}
      />

      <RemovePhotoDialog
        photo={removing}
        name={a.business_name}
        pending={removePhoto.isPending}
        onClose={() => setRemoving(null)}
        onConfirm={(reason) => { void confirmRemove(reason) }}
      />

      <Dialog open={viewing !== null} onOpenChange={(open) => !open && setViewing(null)}>
        <DialogContent className="max-w-3xl p-2 sm:max-w-3xl">
          <DialogTitle className="sr-only">{viewing?.title}</DialogTitle>
          {viewing && <img src={viewing.url} alt="" className="max-h-[80vh] w-full rounded-md object-contain" />}
        </DialogContent>
      </Dialog>
    </div>
  )
}

interface DecisionColumnProps {
  artist: ArtistDetail
  owner: string
  pending: boolean
  onApprove: () => void
  onReject: () => void
  onSuspend: () => void
  onReinstate: () => void
}

function DecisionColumn({ artist: a, owner, pending, onApprove, onReject, onSuspend, onReinstate }: DecisionColumnProps) {
  const account: [string, ReactNode][] = [
    ['Name', owner],
    ['Phone', a.owner.phone],
    ['Email', a.owner.email ?? '—'],
    ['Reviewed', dateTime(a.reviewed_at)],
  ]
  const profile: [string, ReactNode][] = [
    ['Locality', a.locality ?? '—'],
    ['Pincode', a.pincode ?? '—'],
    ['Address', a.address_line ?? '—'],
    ['Map pin', <MapPin key="pin" latitude={a.latitude} longitude={a.longitude} />],
    ['Experience', a.experience_years === null ? '—' : `${a.experience_years} ${a.experience_years === 1 ? 'year' : 'years'}`],
    ['Languages', a.languages.join(', ') || '—'],
  ]
  return (
    <Panel className="flex flex-col gap-2.5 p-3.5">
      <h2 className="text-[13px] font-bold">Account</h2>
      <DetailList label="Account" rows={account} />
      <h2 className="mt-1 text-[13px] font-bold">Location &amp; profile</h2>
      <DetailList label="Location and profile" rows={profile} />
      {a.bio && (
        <div className="rounded-xl bg-row-hover p-2.5 text-[12.5px] leading-normal whitespace-pre-line">
          <b>About</b><br />{a.bio}
        </div>
      )}
      <div className="flex-1" />
      {a.status === 'pending' && (
        <>
          <Button className="h-11 rounded-xl text-sm font-semibold" onClick={onApprove} disabled={pending}>
            {pending ? 'Saving…' : 'Approve & publish'}
          </Button>
          {a.kyc === null && <p className="text-center text-[11.5px] text-destructive">Needs Aadhaar on file before it can be approved.</p>}
          <Button variant="outline" className="h-10 rounded-xl text-[13px] font-semibold text-destructive" onClick={onReject} disabled={pending}>
            Reject
          </Button>
        </>
      )}
      {a.status === 'approved' && (
        <Button variant="outline" className="h-10 rounded-xl text-[13px] font-semibold text-destructive" onClick={onSuspend} disabled={pending}>
          Suspend artist
        </Button>
      )}
      {a.status === 'suspended' && (
        <Button className="h-11 rounded-xl text-sm font-semibold" onClick={onReinstate} disabled={pending}>
          {pending ? 'Saving…' : 'Reinstate'}
        </Button>
      )}
    </Panel>
  )
}

/** The backend accepts a submission only with an area and a pincode. */
const hasLocation = (a: ArtistDetail) => a.area_id !== null && Boolean(a.pincode)

function DetailList({ label, rows }: { label: string; rows: [string, ReactNode][] }) {
  return (
    <dl aria-label={label} className="space-y-2 text-[12.5px]">
      {rows.map(([term, value]) => (
        <div key={term} className="flex justify-between gap-4">
          <dt className="shrink-0 text-muted-foreground">{term}</dt>
          <dd className="min-w-0 text-right font-semibold break-words">{value}</dd>
        </div>
      ))}
    </dl>
  )
}

/** Coordinates as text with a link to OpenStreetMap (free, no key), or a dash when the artist dropped no pin. */
function MapPin({ latitude, longitude }: { latitude: number | null; longitude: number | null }) {
  if (latitude === null || longitude === null) return '—'
  const href = `https://www.openstreetmap.org/?mlat=${latitude}&mlon=${longitude}#map=17/${latitude}/${longitude}`
  return (
    <a href={href} target="_blank" rel="noreferrer" className="text-primary hover:text-primary-hover">
      {latitude.toFixed(5)}, {longitude.toFixed(5)} <span className="sr-only">(open in maps)</span>
    </a>
  )
}

/**
 * The breadcrumb goes back where the admin came from (`?from=` on links from the Directory and the queue);
 * opened from elsewhere, live artists belong to the Directory and the rest to the Verification queue.
 */
function backLink(from: string | null, status: ArtistDetail['status']) {
  const directory = from === 'directory' || (from !== 'queue' && (status === 'approved' || status === 'suspended'))
  return directory ? { to: PATHS.artistDirectory, label: 'Directory' } : { to: PATHS.artists, label: 'Verification' }
}
