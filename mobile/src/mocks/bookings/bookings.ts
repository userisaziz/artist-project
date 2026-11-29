import type { Booking, BookingItem } from '../../types/bookings/bookings';

// Mirrors backend BookingOut (app/booking/schemas.py) as the artist sees it: commission and earning filled in.
// Without `items` in the overrides the booking holds one item made from its legacy fields, as the server sends it.
export function bookingFixture(overrides: Partial<Booking> = {}): Booking {
  const base: Booking = {
    id: 'b-1',
    code: 'AT-10427',
    status: 'confirmed',
    start_at: '2030-11-02T05:30:00Z',
    end_at: '2030-11-02T08:30:00Z',
    address: '12 Residency Rd, Bangalore',
    note: 'Gate code 4411',
    service_name: 'Bridal Classic',
    service_id: 's1',
    duration_minutes: 180,
    quantity: 1,
    quantity_unit: null,
    answers: [],
    artist: { id: 'a1', business_name: 'Ayesha Mehendi Art', photo_url: null, city: 'Bangalore' },
    customer: { id: 'c1', first_name: 'Priya', last_name: 'Sharma', avatar_url: null },
    subtotal_paise: 550000,
    platform_fee_paise: 0,
    total_paise: 550000,
    deposit_paise: 0,
    balance_paise: 550000,
    commission_paise: 55000,
    artist_earning_paise: 495000,
    addons: [],
    deposit_paid_at: null,
    expires_at: '2030-10-30T08:00:00Z',
    responded_at: '2030-10-30T06:00:00Z',
    cancelled_at: null,
    completed_at: null,
    decline_reason: null,
    cancel_reason: null,
    cancelled_by: null,
    refund_due: null,
    created_at: '2030-10-30T05:00:00Z',
    review: null,
    can_review: false,
    reschedule: null,
    reschedule_declined_reason: null,
    ...overrides,
  };
  return { ...base, items: overrides.items ?? [singleItem(base)] };
}

function singleItem(b: Booking): BookingItem {
  const addonsPaise = b.addons.reduce((sum, a) => sum + a.line_paise, 0);
  return {
    id: `${b.id}-i1`,
    service_id: b.service_id,
    service_name: b.service_name,
    duration_minutes: b.duration_minutes,
    unit_price_paise: Math.round((b.subtotal_paise - addonsPaise) / Math.max(1, b.quantity)),
    quantity: b.quantity,
    quantity_unit: b.quantity_unit,
    addons: b.addons,
    answers: b.answers,
    line_paise: b.subtotal_paise,
  };
}

/** A two-service booking as the server sends it: legacy fields summarise the items (name "+ 1 more", durations
 *  added up, add-ons flattened, the first item's quantity). */
export function multiItemBookingFixture(overrides: Partial<Booking> = {}): Booking {
  const items: BookingItem[] = [
    {
      id: 'b-1-i1', service_id: 's1', service_name: 'Bridal Classic', duration_minutes: 180, unit_price_paise: 550000, quantity: 1, quantity_unit: null,
      addons: [{ name: 'Guest mehendi', unit_price_paise: 50000, per_person: true, guests: 2, line_paise: 100000 }],
      answers: [{ key: 'bride_name', label: "Bride's name", value: 'Sara', unit: null }],
      line_paise: 650000,
    },
    {
      id: 'b-1-i2', service_id: 's2', service_name: 'Party makeup', duration_minutes: 60, unit_price_paise: 150000, quantity: 2, quantity_unit: 'person',
      addons: [], answers: [], line_paise: 300000,
    },
  ];
  return bookingFixture({
    service_name: 'Bridal Classic + 1 more',
    duration_minutes: 240,
    end_at: '2030-11-02T09:30:00Z',
    quantity: 1,
    addons: items.flatMap((i) => i.addons),
    answers: items.flatMap((i) => i.answers),
    subtotal_paise: 950000,
    total_paise: 950000,
    balance_paise: 950000,
    commission_paise: 95000,
    artist_earning_paise: 855000,
    items,
    ...overrides,
  });
}
