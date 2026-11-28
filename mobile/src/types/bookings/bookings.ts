import type { BookingReview } from '../reviews/reviews';
import type { FieldAnswer, FieldValue, QuantityUnit } from '../catalog/catalog';

export type BookingStatus = 'requested' | 'confirmed' | 'declined' | 'expired' | 'cancelled' | 'completed';

export type CancelledBy = 'customer' | 'artist' | 'admin';

/** A picked add-on: guests only matter for per-person ones (1 otherwise). */
export interface BookingAddonPick {
  addon_id: string;
  guests: number;
}

export interface BookingInput {
  artist_id: string;
  service_id: string;
  start_at: string;
  address: string;
  note?: string | null;
  addons?: BookingAddonPick[];
  /** Units, for a per-unit service, from its minimum. */
  quantity?: number;
  /** Answers to the service's booking fields, by key. */
  answers?: Record<string, FieldValue>;
}

/** An add-on copied onto the booking when it was requested; its line is already inside subtotal_paise. */
export interface BookingAddon {
  name: string;
  unit_price_paise: number;
  per_person: boolean;
  guests: number;
  line_paise: number;
}

/** BookingOut: money is integer paise, copied onto the booking when it is created. */
export interface Booking {
  id: string;
  code: string;
  status: BookingStatus;
  start_at: string;
  end_at: string;
  address: string;
  note: string | null;
  service_name: string;
  /** The artist's service it was booked for; null once that service no longer exists. */
  service_id: string | null;
  duration_minutes: number;
  /** Units for a per-unit service (people, pieces, boxes…), else 1. */
  quantity: number;
  /** What `quantity` counts, as booked. */
  quantity_unit: QuantityUnit | null;
  /** The customer's answers to the booking fields, as asked. */
  answers: FieldAnswer[];
  artist: { id: string; business_name: string; photo_url: string | null; city: string };
  /** avatar_url: the customer's photo, null without one (older servers leave it out). */
  customer: { id: string; first_name: string | null; last_name: string | null; avatar_url?: string | null };
  subtotal_paise: number;
  platform_fee_paise: number;
  total_paise: number;
  deposit_paise: number;
  balance_paise: number;
  /** Artist and admin responses only: customer-facing responses carry null. */
  commission_paise: number | null;
  artist_earning_paise: number | null;
  addons: BookingAddon[];
  deposit_paid_at: string | null;
  /** min(created + 3h, start_at): a request close to its start must be answered before it begins. */
  expires_at: string;
  responded_at: string | null;
  cancelled_at: string | null;
  completed_at: string | null;
  decline_reason: string | null;
  cancel_reason: string | null;
  cancelled_by: CancelledBy | null;
  refund_due: boolean | null;
  created_at: string;
  /** Increment 6: the review of this booking. Customers see their own in any state; artists only a public one. */
  review: BookingReview | null;
  /** Completed, not reviewed yet and within 30 days of completion. */
  can_review: boolean;
  /** A customer's pending request to move a confirmed booking; it keeps its time until the artist accepts. */
  reschedule: { start_at: string; end_at: string; expires_at: string; requested_at: string } | null;
  /** Why the artist declined the last request to move it. */
  reschedule_declined_reason: string | null;
}

export type CustomerBookingScope = 'upcoming' | 'past';

export type ArtistBookingScope = 'requests' | 'upcoming' | 'past';

/** GET /artists/me/dashboard */
export interface ArtistDashboard {
  requests: number;
  /** Requests that lapse within the next few hours unless answered. */
  requests_expiring_soon: number;
  /** Customers waiting on an answer to a new time. */
  reschedules_pending: number;
  /** Custom-quote enquiries with no quote sent yet. */
  enquiries_open: number;
  upcoming: number;
  upcoming_this_week: number;
  completed_this_month: number;
  earnings_this_month_paise: number;
  completed_last_month: number;
  earnings_last_month_paise: number;
  /** Average over public reviews, one decimal; null until the first review. */
  rating: number | null;
  review_count: number;
  /** The last six IST months, oldest first, empty months included. */
  trend: MonthEarnings[];
  today: Booking[];
}

/** GET /artists/me/earnings: one IST month. */
export interface MonthEarnings {
  month: string; // 'YYYY-MM'
  bookings: number;
  earnings_paise: number;
}
