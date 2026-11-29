import { rupees } from '@/lib/format'
import type { BookingAddon } from '@/lib/types'

/** Add-ons booked with one service; each line is already counted in that service's line total. */
export function BookingAddons({ addons }: { addons: BookingAddon[] }) {
  if (addons.length === 0) return null
  return (
    <section aria-label="Add-ons">
      <h4 className="mb-1 text-[11.5px] text-muted-foreground">Add-ons</h4>
      <table className="w-full text-[13px]">
        <thead>
          <tr className="text-left text-[11px] font-bold tracking-[0.06em] text-muted-foreground uppercase">
            <th className="py-2 font-bold">Add-on</th>
            <th className="py-2 text-right font-bold">Unit price</th>
            <th className="py-2 text-right font-bold">Guests</th>
            <th className="py-2 text-right font-bold">Total</th>
          </tr>
        </thead>
        <tbody>
          {addons.map((a, i) => (
            <tr key={`${a.name}-${i}`} className="border-t border-line-soft">
              <td className="py-2.5 font-semibold">{a.name}</td>
              <td className="py-2.5 text-right tabular-nums">{rupees(a.unit_price_paise)}{a.per_person ? ' / person' : ''}</td>
              <td className="py-2.5 text-right tabular-nums">{a.per_person ? a.guests : '—'}</td>
              <td className="py-2.5 text-right font-semibold tabular-nums">{rupees(a.line_paise)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  )
}
