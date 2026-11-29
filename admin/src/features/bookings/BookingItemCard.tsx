import { useId, type ReactNode } from 'react'
import { duration, quantityOf, rupees, servicePrice } from '@/lib/format'
import type { BookingItem } from '@/lib/types'
import { BookingAddons } from './BookingAddons'
import { BookingAnswers } from './BookingAnswers'

/** One booked service: what was ordered and at what price, its own add-ons and answers, and its line total. */
export function BookingItemCard({ item }: { item: BookingItem }) {
  const headingId = useId()
  const facts: [string, ReactNode][] = [
    ...(item.quantity_unit ? [['Quantity', quantityOf(item.quantity, item.quantity_unit)] as [string, ReactNode]] : []),
    ['Unit price', servicePrice({
      price_paise: item.unit_price_paise, pricing_unit: item.quantity_unit ? 'per_unit' : 'package', quantity_unit: item.quantity_unit, min_quantity: 1,
    })],
    ['Duration', duration(item.duration_minutes)],
  ]
  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-3.5 py-4 first:pt-0 last:pb-0">
      <div className="flex items-baseline justify-between gap-4">
        <h3 id={headingId} className="text-[13.5px] font-bold">{item.service_name}</h3>
        <span className="text-sm font-semibold tabular-nums">{rupees(item.line_paise)}</span>
      </div>
      <dl className="grid grid-cols-3 gap-x-5 gap-y-4">
        {facts.map(([label, value]) => (
          <div key={label} className="min-w-0">
            <dt className="text-[11.5px] text-muted-foreground">{label}</dt>
            <dd className="mt-[3px] text-sm font-semibold break-words">{value}</dd>
          </div>
        ))}
      </dl>
      <BookingAddons addons={item.addons} />
      <BookingAnswers answers={item.answers} />
    </section>
  )
}
