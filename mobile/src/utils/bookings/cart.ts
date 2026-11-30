import type { BookableService, BookingAddonPick, CartItem } from '../../types/bookings/bookings';
import { addonLines, addonsTotal, decodeAddonPicks, encodeAddonPicks, parseQuantity, type AddonLine } from './addons';
import { serviceMinutes } from '../common/service-time';

export const MAX_BOOKING_ITEMS = 8; // backend app.booking.constants.MAX_BOOKING_ITEMS

const ITEM_SEP = ';';
const FIELD_SEP = '~';

/** The cart as one route param: items joined by ";", each "serviceId~quantity~addons", the add-ons as
 *  encodeAddonPicks writes them ("id:guests,id:guests"). E.g. "s1~1~ad1:4,ad2:1;s2~3~". */
export function encodeCart(items: CartItem[]): string {
  return items.map((i) => [i.service_id, i.quantity, encodeAddonPicks(i.addons)].join(FIELD_SEP)).join(ITEM_SEP);
}

/** Whether a service can be an item: made-to-order ones are quoted, not booked by slot. */
export function isBookable(service: BookableService): boolean {
  return service.fulfilment === 'appointment';
}

/** The route param back as a cart, keeping only what the artist can still be booked for: known appointment
 *  services, each once, at most MAX_BOOKING_ITEMS; a per-unit quantity from its minimum (1 for a package);
 *  add-ons that service offers. Anything else in the string is dropped. */
export function decodeCart(raw: string | undefined, services: BookableService[]): CartItem[] {
  const items: CartItem[] = [];
  for (const part of (raw ?? '').split(ITEM_SEP)) {
    const [id, qty, addons] = part.split(FIELD_SEP);
    const service = id ? services.find((s) => s.id === id) : undefined;
    if (!service || !isBookable(service) || items.some((i) => i.service_id === id)) continue;
    if (items.length === MAX_BOOKING_ITEMS) break;
    items.push({
      service_id: service.id,
      quantity: service.pricing_unit === 'per_unit' ? parseQuantity(qty, service.min_quantity) : 1,
      addons: decodeAddonPicks(addons, service.addons),
    });
  }
  return items;
}

/** The booking flow's params: `items` once the cart exists; entering from a service (Service detail, the
 *  storefront, a post) still passes the one service as serviceId / addons / qty. A type, not an interface: route
 *  params must be indexable. */
export type CartParams = {
  items?: string;
  serviceId?: string;
  addons?: string;
  qty?: string;
};

export function cartFromParams(params: CartParams, services: BookableService[]): CartItem[] {
  const fromItems = decodeCart(params.items, services);
  if (fromItems.length) return fromItems;
  return params.serviceId ? decodeCart([params.serviceId, params.qty ?? '', params.addons ?? ''].join(FIELD_SEP), services) : [];
}

/** A cart item with its service and prices worked out like the server does. */
export interface CartLine {
  item: CartItem;
  service: BookableService;
  /** Unit price × quantity, without add-ons. */
  service_paise: number;
  addons: AddonLine[];
  /** service_paise + the add-on lines. */
  line_paise: number;
  /** How long this service books the artist: its duration, × the quantity when it is timed per unit. */
  minutes: number;
}

export function cartLines(items: CartItem[], services: BookableService[]): CartLine[] {
  return items.flatMap((item) => {
    const service = services.find((s) => s.id === item.service_id);
    if (!service) return [];
    const addons = addonLines(service.addons, item.addons);
    const servicePaise = service.price_paise * item.quantity;
    return [{ item, service, service_paise: servicePaise, addons, line_paise: servicePaise + addonsTotal(addons), minutes: serviceMinutes(service, item.quantity) }];
  });
}

/** What the breakdown is worked out on: every item's line added up. */
export function cartSubtotal(lines: CartLine[]): number {
  return lines.reduce((sum, l) => sum + l.line_paise, 0);
}

/** How long the artist is booked for: the services back to back, each at its own time (one timed per person takes
 *  longer for more people). */
export function cartDuration(lines: CartLine[]): number {
  return lines.reduce((sum, l) => sum + l.minutes, 0);
}

export function cartAddonCount(lines: CartLine[]): number {
  return lines.reduce((sum, l) => sum + l.addons.length, 0);
}

/** "Bridal Classic + Party makeup": the services in the cart, in order. */
export function cartTitle(lines: CartLine[]): string {
  return lines.map((l) => l.service.name).join(' + ');
}

/** The artist's services that can still be added: bookable and not in the cart yet; none once it is full. */
export function addableServices<S extends BookableService>(services: S[], items: CartItem[]): S[] {
  if (items.length >= MAX_BOOKING_ITEMS) return [];
  return services.filter((s) => isBookable(s) && !items.some((i) => i.service_id === s.id));
}

/** Adds a service at its minimum quantity with no add-ons; the cart stays as it was if it can't take it. */
export function addToCart(items: CartItem[], service: BookableService): CartItem[] {
  if (!addableServices([service], items).length) return items;
  return [...items, { service_id: service.id, quantity: service.pricing_unit === 'per_unit' ? service.min_quantity : 1, addons: [] }];
}

/** Removes a service; the last one stays (a booking holds at least one). */
export function removeFromCart(items: CartItem[], serviceId: string): CartItem[] {
  return items.length > 1 ? items.filter((i) => i.service_id !== serviceId) : items;
}

export function updateCartItem(items: CartItem[], serviceId: string, change: { quantity?: number; addons?: BookingAddonPick[] }): CartItem[] {
  return items.map((i) => (i.service_id === serviceId ? { ...i, ...change } : i));
}
