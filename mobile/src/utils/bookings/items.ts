import type { Booking, BookingItem } from '../../types/bookings/bookings';

/** The services on a booking. A booking cached before items existed has none, so its legacy fields stand in as
 *  the one item it was. */
export function bookingItems(b: Booking): BookingItem[] {
  if (b.items?.length) return b.items;
  const addonsPaise = b.addons.reduce((sum, a) => sum + a.line_paise, 0);
  const quantity = Math.max(1, b.quantity);
  return [{
    id: b.id,
    service_id: b.service_id,
    service_name: b.service_name,
    duration_minutes: b.duration_minutes,
    unit_price_paise: Math.round((b.subtotal_paise - addonsPaise) / quantity),
    quantity,
    quantity_unit: b.quantity_unit,
    addons: b.addons,
    answers: b.answers,
    line_paise: b.subtotal_paise,
  }];
}

/** The services to find a new time for, or null when one of them is no longer offered (it can't be moved then). */
export function bookingServiceIds(b: Booking): string[] | null {
  const ids = bookingItems(b).map((i) => i.service_id);
  return ids.every((id): id is string => !!id) ? ids : null;
}

/** An item's service line without its add-ons: unit price × quantity. */
export function itemServicePaise(item: BookingItem): number {
  return item.unit_price_paise * item.quantity;
}
