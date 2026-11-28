import type { Href } from 'expo-router';

/** A notification's link checked before navigating: only an in-app path inside `area` ("/customer/booking/b1").
 *  Anything else (another area, a scheme, "//host", odd characters) is null, so a bad link never becomes a route. */
export function safeNotificationLink(link: string | null | undefined, area: 'customer' | 'artist'): Href | null {
  if (!link || !link.startsWith(`/${area}/`) || link.includes('//')) return null;
  return /^[A-Za-z0-9/_\-?=&.%]+$/.test(link) ? (link as Href) : null;
}
