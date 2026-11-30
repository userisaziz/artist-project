import type { Category, FieldValue, PricingUnit, QuantityUnit, ServiceAddon, ServiceExtrasInput } from '../catalog/catalog';

export type ArtistStatus = 'draft' | 'pending' | 'approved' | 'rejected' | 'suspended';

export type ServiceStatus = 'approved' | 'pending' | 'rejected';

/** One bookable service on the artist's menu. Prices are integer paise (₹1 = 100). */
export interface ServiceItem {
  id: string;
  category_id: number;
  /** Same value as category_id; rows from before subcategories point at a top-level category. */
  subcategory_id: number;
  template_id: number | null; // null = the artist's own (custom) service
  name: string;
  price_paise: number;
  duration_minutes: number;
  /** per_unit: price_paise is per `quantity_unit`, from `min_quantity`. */
  pricing_unit: PricingUnit;
  quantity_unit: QuantityUnit | null;
  min_quantity: number;
  /** per_unit only: true when the duration is for each unit (booked time = duration × quantity); always false for a package. */
  duration_per_unit: boolean;
  /** The artist's answers to the subcategory's listing fields, by key. */
  attributes: Record<string, FieldValue>;
  description: string | null;
  /** "What's included" lines, in order. */
  included_items: string[];
  addons: ServiceAddon[];
  /** The package's own photo (card size); null when it has none. */
  photo_url: string | null;
  status: ServiceStatus; // onboarding picks from the admin's list, so those are approved at once
  rejection_reason: string | null;
  /** The artist's own subcategory suggestion this service was filed under (it sits under the parent meanwhile). */
  suggested_subcategory?: { id: string; name: string; status: 'pending' | 'approved' | 'rejected' } | null;
}

/** Image URLs are built by the server from the storage key; the app never builds storage URLs. */
export interface PortfolioPhoto {
  id: string;
  key: string;
  width: number;
  height: number;
  thumb_url: string;
  card_url: string;
  full_url: string;
}

export interface ArtistProfile {
  id: string;
  status: ArtistStatus;
  business_name: string;
  city: string;
  /** The catalog area picked in the Location step (GET /areas); null for older free-text areas. */
  area_id: number | null;
  /** The area clients see, e.g. "Koramangala". Null until the Location step is saved. */
  locality: string | null;
  pincode: string | null;
  /** Studio / house no. Only the artist (and admins) ever see it. */
  address_line: string | null;
  /** The studio pin from "Use my current location"; never public (clients only see a distance). */
  latitude: number | null;
  longitude: number | null;
  bio: string | null;
  experience_years: number | null;
  /** Languages the artist speaks, in the order they picked them (backend Language values). */
  languages: string[];
  photo_key: string | null;
  photo_url: string | null;
  categories: Category[];
  services: ServiceItem[];
  photos: PortfolioPhoto[]; // first = cover
  /** Identity proof on file. Only the last 4 digits ever reach the app: never the number, keys or images. */
  kyc: { aadhaar_last4: string } | null;
  rejection_reason: string | null;
  submitted_at: string | null;
  reviewed_at: string | null;
}

export interface ProfileInput {
  business_name: string;
  city: string;
  category_ids: number[];
  photo_key: string | null;
  bio?: string | null;
  /** Left out or null: not given. Saving the profile replaces both. */
  experience_years?: number | null;
  languages?: string[];
}

/** PUT /artists/me/location. The area (from GET /areas) sets the area name and the city; leaving out address_line clears it. */
export interface LocationInput {
  area_id: number;
  pincode: string;
  address_line?: string | null;
  /** Both or neither. Leaving them out clears the pin. */
  latitude?: number | null;
  longitude?: number | null;
}

/** POST /artists/me/services: a template from the catalog, with the artist's own price and duration. */
export interface ServiceInput extends ServiceExtrasInput {
  template_id: number;
  price_paise: number;
  duration_minutes: number;
  description?: string | null;
  pricing_unit?: PricingUnit;
  /** per_unit: defaults to the category's unit. */
  quantity_unit?: QuantityUnit | null;
  min_quantity?: number;
  /** per_unit: left out, the server times it per unit for a person or an hour, else once. */
  duration_per_unit?: boolean;
  attributes?: Record<string, FieldValue>;
}

export interface PhotoInput {
  key: string;
  width: number;
  height: number;
}

/** PUT /artists/me/kyc. All three are required on every call ("Replace details" re-sends everything). */
export interface KycInput {
  aadhaar_number: string;
  front_key: string;
  back_key: string;
}

export type UploadPurpose = 'artist_photo' | 'portfolio' | 'aadhaar' | 'post' | 'shop' | 'service' | 'chat';

/** Send the image to `upload_url`, then send `key` to our API (backend app/upload/schemas.py UploadOut).
 *  POST: multipart form of `fields` plus the image as `file` (Cloudinary). PUT: the raw image with `headers` (R2). */
export interface UploadTicket {
  upload_url: string;
  method: 'POST' | 'PUT';
  fields: Record<string, string>;
  headers: Record<string, string>;
  key: string;
}

/** A mandatory profile requirement the artist hasn't met (GET /artists/me/requirements). */
export interface PendingRequirement {
  key: string;
  title: string;
  body: string;
  /** Artist-app route that completes it, e.g. /artist/location. */
  action: string;
  /** After this the artist is on hold: hidden from clients and taking no new requests. */
  due_at: string;
  overdue: boolean;
}

export interface MyRequirements {
  on_hold: boolean;
  items: PendingRequirement[];
}

/** PATCH /artists/me/details: only the fields sent change (no new review for an approved artist). */
export interface DetailsInput {
  experience_years?: number | null;
  languages?: string[];
}
