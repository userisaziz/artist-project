import type { Booking, BookingItem } from '../../types/bookings/bookings';
import { quantityLabel } from './addons';
import { formatDuration } from '../common/format';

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

/** The services (at their quantities) to find a new time for, or null when one of them is no longer offered (it
 *  can't be moved then). */
export function bookingSlotItems(b: Booking): { service_id: string; quantity: number }[] | null {
  const items = bookingItems(b);
  return items.every((i) => !!i.service_id) ? items.map((i) => ({ service_id: i.service_id ?? '', quantity: i.quantity })) : null;
}

/** An item's service line without its add-ons: unit price × quantity. */
export function itemServicePaise(item: BookingItem): number {
  return item.unit_price_paise * item.quantity;
}

/** "Mehendi × 30 boxes" for a per-unit item, the plain name for a package. */
export function itemTitle(item: BookingItem): string {
  const count = quantityLabel(item.quantity, item.quantity_unit, item.quantity_unit !== null);
  return count ? `${item.service_name} × ${count}` : item.service_name;
}

/** How long an item books the artist: "3 hr 20 min for 5 people" for several units of a per-unit service (the server
 *  already timed it by the quantity when it is timed per unit), else the duration. */
export function itemDurationLabel(item: BookingItem): string {
  const count = item.quantity > 1 ? quantityLabel(item.quantity, item.quantity_unit, item.quantity_unit !== null) : undefined;
  return count ? `${formatDuration(item.duration_minutes)} for ${count}` : formatDuration(item.duration_minutes);
}

/** Whether a booking's length is worth spelling out next to its start: several services, or several units of one. */
export function showsBookedTime(items: BookingItem[]): boolean {
  return items.length > 1 || items.some((i) => i.quantity_unit !== null && i.quantity > 1);
}

/** A booking's items as order-summary lines: each service with its own add-ons. */
export function summaryLines(b: Booking) {
  return bookingItems(b).map((item) => ({
    key: item.id,
    serviceName: item.service_name,
    servicePaise: itemServicePaise(item),
    quantityLabel: quantityLabel(item.quantity, item.quantity_unit, item.quantity_unit !== null),
    addons: item.addons,
  }));
}
