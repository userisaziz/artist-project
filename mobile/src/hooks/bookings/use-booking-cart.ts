import { useState } from 'react';
import { useRouter } from 'expo-router';
import {
  addToCart, cartAddonCount, cartDuration, cartFromParams, cartLines, cartServiceIds, cartSubtotal, cartTitle, encodeCart, removeFromCart,
  updateCartItem, type CartParams,
} from '../../utils/bookings/cart';
import type { BookableService, BookingAddonPick, CartItem } from '../../types/bookings/bookings';

/** The booking "cart" of one artist's services, read from the route params and, once edited, written back to
 *  them (`items`), so going back to Date & time or a slot conflict keeps it. `services` is the artist's list. */
export function useBookingCart(params: CartParams, services: BookableService[] | undefined) {
  const router = useRouter();
  const [edited, setEdited] = useState<CartItem[] | null>(null);
  const all = services ?? [];
  const items = edited ?? cartFromParams(params, all);
  const lines = cartLines(items, all);

  const set = (next: CartItem[]) => {
    if (next === items) return;
    setEdited(next);
    router.setParams({ items: encodeCart(next) });
  };

  return {
    items,
    lines,
    encoded: encodeCart(items),
    serviceIds: cartServiceIds(items),
    subtotal: cartSubtotal(lines),
    duration: cartDuration(lines),
    addonCount: cartAddonCount(lines),
    title: cartTitle(lines),
    add: (service: BookableService) => set(addToCart(items, service)),
    remove: (serviceId: string) => set(removeFromCart(items, serviceId)),
    update: (serviceId: string, change: { quantity?: number; addons?: BookingAddonPick[] }) => set(updateCartItem(items, serviceId, change)),
  };
}
