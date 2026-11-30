import type { BookingReview } from '../reviews/reviews';
import type { FieldAnswer, FieldDef, FieldValue, Fulfilment, PricingUnit, QuantityUnit, ServiceAddon } from '../catalog/catalog';

export type BookingStatus = 'requested' | 'confirmed' | 'declined' | 'expired' | 'cancelled' | 'completed';

export type CancelledBy = 'customer' | 'artist' | 'admin';

/** A picked add-on: guests only matter for per-person ones (1 otherwise). */
export interface BookingAddonPick {
  addon_id: string;
  guests: number;
}

/** One service in the booking "cart": units (per-unit, from its minimum; 1 for a package) and its add-ons. */
export interface CartItem {
  service_id: string;
  quantity: number;
  addons: BookingAddonPick[];
}

/** One item of POST /bookings: a cart item plus the answers to that service's booking fields, by key. */
export interface BookingItemInput extends CartItem {
  answers?: Record<string, FieldValue>;
}

/** POST /bookings: one artist, one start, 1..MAX_BOOKING_ITEMS distinct appointment services. */
export interface BookingInput {
  artist_id: string;
  start_at: string;
  address: string;
  note?: string | null;
  items: BookingItemInput[];
}

/** What the cart needs of one of the artist's services (the storefront's service carries all of it). */
export interface BookableService {
  id: string;
  name: string;
  price_paise: number;
  duration_minutes: number;
  pricing_unit: PricingUnit;
  quantity_unit: QuantityUnit | null;
  min_quantity: number;
  /** per_unit only: true when the duration is for each unit (booked time = duration × quantity); always false for a package. */
  duration_per_unit: boolean;
  fulfilment: Fulfilment;
  addons: ServiceAddon[];
  booking_fields: FieldDef[];
}

/** An add-on copied onto the booking when it was requested; its line is already inside subtotal_paise. */
export interface BookingAddon {
  name: string;
  unit_price_paise: number;
  per_person: boolean;
  guests: number;
  line_paise: number;
}

/** One service of a booking, copied onto it when requested: line_paise = unit price × quantity + its add-ons. */
export interface BookingItem {
  id: string;
  /** null once the artist's service no longer exists. */
  service_id: string | null;
  service_name: string;
  duration_minutes: number;
  unit_price_paise: number;
  quantity: number;
  quantity_unit: QuantityUnit | null;
  addons: BookingAddon[];
  answers: FieldAnswer[];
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
  /** The first item's name, plus " + N more" when it holds several services. */
  service_name: string;
  /** The first item's service; null once that service no longer exists. */
  service_id: string | null;
  /** All the items' durations added up. */
  duration_minutes: number;
  /** Every service booked, at least one. Optional only for data cached before items existed. */
  items?: BookingItem[];
  /** The first item's units for a per-unit service (people, pieces, boxes…), else 1. */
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
