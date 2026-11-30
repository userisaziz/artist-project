import { bookingItems, bookingSlotItems, itemServicePaise } from '../../utils/bookings/items';
import { bookingFixture, multiItemBookingFixture } from '../../mocks/bookings/bookings';

it('uses the booking’s items when the server sent them', () => {
  const b = multiItemBookingFixture();
  expect(bookingItems(b).map((i) => i.service_name)).toEqual(['Bridal Classic', 'Party makeup']);
  expect(bookingSlotItems(b)).toEqual([{ service_id: 's1', quantity: 1 }, { service_id: 's2', quantity: 2 }]);
  expect(itemServicePaise(bookingItems(b)[1])).toBe(300000);
});

it('falls back to the legacy fields for a booking cached before items existed', () => {
  const b = { ...bookingFixture({
    service_name: 'Return gifts', quantity: 30, quantity_unit: 'box', subtotal_paise: 1_000_000,
    addons: [{ name: 'Gift wrap', unit_price_paise: 100000, per_person: false, guests: 1, line_paise: 100000 }],
  }), items: undefined };
  const [only] = bookingItems(b);
  expect(bookingItems(b)).toHaveLength(1);
  expect(only).toMatchObject({ service_id: 's1', service_name: 'Return gifts', quantity: 30, quantity_unit: 'box', unit_price_paise: 30000, line_paise: 1_000_000 });
  expect(only.addons).toHaveLength(1);
});

it('can’t look for a new time once one of the services is gone', () => {
  const [first, second] = multiItemBookingFixture().items ?? [];
  expect(bookingSlotItems(multiItemBookingFixture({ items: [first, { ...second, service_id: null }] }))).toBeNull();
  expect(bookingSlotItems({ ...bookingFixture({ service_id: null }), items: [] })).toBeNull();
});
