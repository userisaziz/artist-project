import type { Booking } from '../../types/bookings/bookings';

/** One step of a booking's history: `at` is when it happened, null for a step still ahead. */
export interface TimelineStep {
  key: string;
  label: string;
  at: string | null;
  /** An ending that isn't the service (declined, expired, cancelled). */
  ended: boolean;
}

type TimelineFields = Pick<Booking, 'status' | 'created_at' | 'responded_at' | 'expires_at' | 'cancelled_at' | 'completed_at'>;

/** Requested → confirmed → completed, or the step where it ended instead, with the times from the booking. */
export function bookingTimeline(b: TimelineFields): TimelineStep[] {
  const requested: TimelineStep = { key: 'requested', label: 'Requested', at: b.created_at, ended: false };
  const confirmed: TimelineStep = { key: 'confirmed', label: 'Confirmed', at: b.responded_at, ended: false };
  switch (b.status) {
    case 'requested':
      return [requested, { ...confirmed, at: null }, { key: 'completed', label: 'Completed', at: null, ended: false }];
    case 'confirmed':
      return [requested, confirmed, { key: 'completed', label: 'Completed', at: null, ended: false }];
    case 'completed':
      return [requested, confirmed, { key: 'completed', label: 'Completed', at: b.completed_at, ended: false }];
    case 'declined':
      return [requested, { key: 'declined', label: 'Declined', at: b.responded_at, ended: true }];
    case 'expired':
      return [requested, { key: 'expired', label: 'Expired without an answer', at: b.expires_at, ended: true }];
    case 'cancelled':
      // Cancelled before the artist answered has no confirmed step.
      return [requested, ...(b.responded_at ? [confirmed] : []), { key: 'cancelled', label: 'Cancelled', at: b.cancelled_at, ended: true }];
  }
}
