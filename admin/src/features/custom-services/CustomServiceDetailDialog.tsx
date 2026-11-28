import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { Check, X } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { dateTime, duration, rupees } from '@/lib/format'
import { artistPath } from '@/lib/paths'
import type { CustomServiceItem, ServiceStatus } from '@/lib/types'
import { priceLabel } from './utils'

const STATUS: Record<ServiceStatus, { label: string; tone: 'warning' | 'success' | 'danger' }> = {
  pending: { label: 'Pending review', tone: 'warning' },
  approved: { label: 'Approved', tone: 'success' },
  rejected: { label: 'Rejected', tone: 'danger' },
}

interface CustomServiceDetailDialogProps {
  /** The service shown; null keeps the dialog closed. */
  item: CustomServiceItem | null
  pending: boolean
  onClose: () => void
  /** Hand over to the page's approve confirmation or reject-reason dialog. */
  onApprove: (item: CustomServiceItem) => void
  onReject: (item: CustomServiceItem) => void
}

/** Everything the artist submitted for one custom service, so the admin can read it in full before deciding. */
export function CustomServiceDetailDialog({ item, pending, onClose, onApprove, onReject }: CustomServiceDetailDialogProps) {
  return (
    <Dialog open={item !== null} onOpenChange={(open) => { if (!open) onClose() }}>
      <DialogContent className="sm:max-w-lg">
        {item && <CustomServiceDetail item={item} pending={pending} onApprove={onApprove} onReject={onReject} />}
      </DialogContent>
    </Dialog>
  )
}

interface CustomServiceDetailProps {
  item: CustomServiceItem
  pending: boolean
  onApprove: (item: CustomServiceItem) => void
  onReject: (item: CustomServiceItem) => void
}

function CustomServiceDetail({ item, pending, onApprove, onReject }: CustomServiceDetailProps) {
  const rows: [string, ReactNode][] = [
    ['Artist', <Link key="artist" to={artistPath(item.artist_id)} className="text-primary hover:text-primary-hover">{item.business_name}</Link>],
    ['Category', item.category ? `${item.category.name} › ${item.subcategory.name}` : item.subcategory.name],
    ['Price', priceLabel(item)],
    ['Duration', duration(item.duration_minutes)],
    ['Submitted', dateTime(item.created_at)],
    ['Status', <Badge key="status" variant={STATUS[item.status].tone}>{STATUS[item.status].label}</Badge>],
  ]
  return (
    <>
      <DialogHeader>
        <DialogTitle>{item.name}</DialogTitle>
        <DialogDescription>Custom service proposed by {item.business_name}.</DialogDescription>
      </DialogHeader>
      <dl aria-label="Service details" className="space-y-2 text-[13px]">
        {rows.map(([term, value]) => (
          <div key={term} className="flex justify-between gap-4">
            <dt className="text-muted-foreground">{term}</dt>
            <dd className="text-right font-semibold">{value}</dd>
          </div>
        ))}
      </dl>
      <DetailSection title="Description">
        {item.description ? <p className="whitespace-pre-line">{item.description}</p> : <p className="text-muted-foreground">No description.</p>}
      </DetailSection>
      {item.included_items.length > 0 && (
        <DetailSection title="Included">
          <ul className="list-disc pl-5">{item.included_items.map((text) => <li key={text}>{text}</li>)}</ul>
        </DetailSection>
      )}
      {item.addons.length > 0 && (
        <DetailSection title="Add-ons">
          <ul className="space-y-1">
            {item.addons.map((addon) => (
              <li key={addon.id} className="flex justify-between gap-4">
                <span>{addon.name}</span>
                <span className="font-semibold tabular-nums">+{rupees(addon.price_paise)}{addon.per_person ? ' / person' : ''}</span>
              </li>
            ))}
          </ul>
        </DetailSection>
      )}
      {item.rejection_reason && <p className="text-[13px] text-destructive">Sent back: {item.rejection_reason}</p>}
      {item.status === 'pending' && (
        <DialogFooter>
          <Button variant="outline" onClick={() => onReject(item)} disabled={pending}><X /> Reject</Button>
          <Button onClick={() => onApprove(item)} disabled={pending}><Check /> Approve</Button>
        </DialogFooter>
      )}
    </>
  )
}

function DetailSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section aria-label={title} className="text-[13px]">
      <h3 className="mb-1 text-[11px] font-bold tracking-[0.06em] text-muted-foreground uppercase">{title}</h3>
      {children}
    </section>
  )
}
