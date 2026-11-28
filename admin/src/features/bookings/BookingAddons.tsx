import { Panel } from '@/components/console/panel'
import { rupees } from '@/lib/format'
import type { BookingAddon } from '@/lib/types'

/** Add-ons booked with the service; each line is already counted in the booking's subtotal. */
export function BookingAddons({ addons }: { addons: BookingAddon[] }) {
  if (addons.length === 0) return null
  return (
    <Panel className="px-5 py-[18px]" aria-label="Add-ons">
      <h2 className="mb-3.5 text-sm font-bold">Add-ons</h2>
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
    </Panel>
  )
}
