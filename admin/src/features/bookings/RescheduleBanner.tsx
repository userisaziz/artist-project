import { istDateTime, istTimeOnly } from '@/lib/format'
import type { AdminBooking } from '@/lib/types'

/** The customer's pending ask to move the booking: the booking keeps its times until the artist accepts. */
export function RescheduleBanner({ booking: b }: { booking: AdminBooking }) {
  if (!b.reschedule) {
    if (!b.reschedule_declined_reason) return null
    return (
      <div className="rounded-xl bg-halo p-3.5 text-[13px]">
        <span className="font-semibold">Reschedule declined:</span> {b.reschedule_declined_reason}
      </div>
    )
  }
  const r = b.reschedule
  return (
    <div role="status" className="rounded-xl bg-warning-soft p-3.5 text-[13px]">
      <span className="font-semibold">Reschedule requested:</span> {istDateTime(r.start_at)} – {istTimeOnly(r.end_at)} IST.{' '}
      Waiting for the artist until {istDateTime(r.expires_at)} IST.
    </div>
  )
}
