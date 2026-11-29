import { Panel } from '@/components/console/panel'
import { duration } from '@/lib/format'
import type { AdminBooking } from '@/lib/types'
import { BookingItemCard } from './BookingItemCard'
import { itemsOf } from './items'

/** Every service on the booking, in the customer's order, with the time they take together. */
export function BookingItems({ booking }: { booking: AdminBooking }) {
  const items = itemsOf(booking)
  return (
    <Panel className="px-5 py-[18px]" aria-label="Services">
      <div className="mb-3.5 flex items-baseline justify-between gap-4">
        <h2 className="text-sm font-bold">{items.length === 1 ? 'Service' : `Services (${items.length})`}</h2>
        <span className="text-[12.5px] text-muted-foreground">Total duration {duration(booking.duration_minutes)}</span>
      </div>
      <div className="flex flex-col divide-y divide-line-soft">
        {items.map((item) => <BookingItemCard key={item.id} item={item} />)}
      </div>
    </Panel>
  )
}
