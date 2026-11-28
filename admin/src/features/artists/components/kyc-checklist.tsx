import { Check, X } from 'lucide-react'
import { Panel } from '@/components/console/panel'
import type { ArtistDetail } from '@/lib/types'

/** "3 photos", "none yet": optional items are counted, never marked as failing. */
const countOf = (n: number, noun: string) => (n === 0 ? 'none yet' : `${n} ${noun}${n === 1 ? '' : 's'}`)

/**
 * What the reviewer checks before approving. Required items mirror what the backend needs to accept a
 * submission (categories, a location with area and pincode, Aadhaar); the rest are optional extras an
 * approved artist can add later, so they are shown as plain facts.
 */
export function KycChecklist({ artist: a }: { artist: ArtistDetail }) {
  const location = [a.locality, a.pincode].filter(Boolean).join(' · ')
  const required = [
    { label: 'Categories', done: a.categories.length > 0, detail: a.categories.map((c) => c.name).join(', ') },
    { label: 'Location', done: a.area_id !== null && Boolean(a.pincode), detail: location },
    { label: 'Aadhaar on file', done: a.kyc !== null, detail: '' },
  ]
  const optional = [
    { label: 'Profile photo', value: a.photo_url ? 'added' : 'none yet' },
    { label: 'Services', value: countOf(a.services.length, 'service') },
    { label: 'Portfolio', value: countOf(a.photos.length, 'photo') },
    { label: 'About', value: a.bio?.trim() ? 'written' : 'none yet' },
  ]
  return (
    <Panel className="flex flex-col gap-0.5 p-3.5" aria-label="KYC checklist">
      <h2 className="mb-1.5 text-[13px] font-bold">KYC checklist</h2>
      <ul aria-label="Required">
        {required.map((item) => (
          <li key={item.label} className="flex gap-2.5 border-b border-line-soft py-[9px] text-[13px]">
            {item.done
              ? <Check aria-hidden className="mt-0.5 size-3.5 shrink-0 text-success" />
              : <X aria-hidden className="mt-0.5 size-3.5 shrink-0 text-destructive" />}
            <span className="min-w-0 flex-1">
              {item.label}
              {item.detail && <span className="block truncate text-[11.5px] text-muted-foreground">{item.detail}</span>}
            </span>
            <span className="sr-only">{item.done ? 'done' : 'missing'}</span>
          </li>
        ))}
      </ul>
      <h3 className="mt-3 mb-0.5 text-[11px] font-bold tracking-[0.06em] text-muted-foreground uppercase">Optional</h3>
      <dl>
        {optional.map((item) => (
          <div key={item.label} className="flex justify-between gap-2.5 border-b border-line-soft py-[9px] text-[13px] last:border-b-0">
            <dt>{item.label}</dt>
            <dd className="text-muted-foreground">{item.value}</dd>
          </div>
        ))}
      </dl>
    </Panel>
  )
}
