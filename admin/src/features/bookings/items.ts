import type { AdminBooking, BookingItem } from '@/lib/types'

/** The booking's services; an older response without `items` reads as the one service its legacy fields describe. */
export function itemsOf(b: AdminBooking): BookingItem[] {
  if (b.items && b.items.length > 0) return b.items
  const addonsPaise = b.addons.reduce((sum, a) => sum + a.line_paise, 0)
  return [{
    id: b.id, service_id: b.service_id, service_name: b.service_name, duration_minutes: b.duration_minutes,
    unit_price_paise: Math.round((b.subtotal_paise - addonsPaise) / Math.max(b.quantity, 1)),
    quantity: b.quantity, quantity_unit: b.quantity_unit, addons: b.addons, answers: b.answers, line_paise: b.subtotal_paise,
  }]
}
