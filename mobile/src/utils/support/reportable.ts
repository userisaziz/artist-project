import { formatDay, istDateKey } from '../common/time';
import type { ReportableBooking } from '../../types/support/support';

/** The bits of a booking the "What's it about?" choices need (the route passes the customer's bookings). */
interface BookingLike {
  id: string;
  service_name: string;
  start_at: string;
}

export const REPORTABLE_STEP = 3;

/** The newest `limit` bookings as report choices, newest first and without duplicates. A booking the customer came
 *  from ("Get help" on it) is always first, even when it's older than the rest. */
export function reportableBookings(bookings: BookingLike[], limit: number, preferredId?: string | null): ReportableBooking[] {
  const unique = [...new Map(bookings.map((b) => [b.id, b])).values()].sort((a, b) => Date.parse(b.start_at) - Date.parse(a.start_at));
  const preferred = preferredId ? unique.find((b) => b.id === preferredId) : undefined;
  const ordered = preferred ? [preferred, ...unique.filter((b) => b.id !== preferred.id)] : unique;
  return ordered.slice(0, limit).map((b) => ({ id: b.id, label: `${b.service_name} · ${formatDay(istDateKey(b.start_at))}` }));
}
