import {
  MAX_BOOKING_ITEMS, addToCart, addableServices, cartAddonCount, cartDuration, cartFromParams, cartLines, cartSubtotal, cartTitle,
  decodeCart, encodeCart, removeFromCart, updateCartItem,
} from '../../utils/bookings/cart';
import { quantityLabel } from '../../utils/bookings/addons';
import { serviceTimeLabel } from '../../utils/common/service-time';
import type { BookableService, CartItem } from '../../types/bookings/bookings';

const service = (over: Partial<BookableService> = {}): BookableService => ({
  id: 's1', name: 'Bridal Classic', price_paise: 550000, duration_minutes: 180, pricing_unit: 'package', quantity_unit: null, min_quantity: 1, duration_per_unit: false,
  fulfilment: 'appointment', addons: [], booking_fields: [], ...over,
});
const BRIDAL = service({
  addons: [
    { id: 'ad1', name: 'Guest mehendi', price_paise: 50000, per_person: true },
    { id: 'ad2', name: 'Organic henna', price_paise: 40000, per_person: false },
  ],
});
const PARTY = service({ id: 's2', name: 'Party makeup', price_paise: 150000, duration_minutes: 60, pricing_unit: 'per_unit', quantity_unit: 'person', min_quantity: 2 });
const CAKE = service({ id: 's3', name: 'Custom cake', fulfilment: 'made_to_order' });
const SERVICES = [BRIDAL, PARTY, CAKE];

describe('the items route param', () => {
  it('round-trips a cart', () => {
    const cart: CartItem[] = [
      { service_id: 's1', quantity: 1, addons: [{ addon_id: 'ad1', guests: 4 }, { addon_id: 'ad2', guests: 1 }] },
      { service_id: 's2', quantity: 3, addons: [] },
    ];
    const raw = encodeCart(cart);
    expect(raw).toBe('s1~1~ad1:4,ad2:1;s2~3~');
    expect(decodeCart(raw, SERVICES)).toEqual(cart);
  });

  it('drops what can’t be booked: unknown, made-to-order and repeated services, foreign add-ons', () => {
    expect(decodeCart('nope~1~;s3~1~;s1~1~ad9:1,ad2:1;s1~1~', SERVICES)).toEqual([{ service_id: 's1', quantity: 1, addons: [{ addon_id: 'ad2', guests: 1 }] }]);
  });

  it('keeps quantities sane: a package is 1, a per-unit service from its minimum', () => {
    expect(decodeCart('s1~5~;s2~1~', SERVICES)).toEqual([
      { service_id: 's1', quantity: 1, addons: [] },
      { service_id: 's2', quantity: 2, addons: [] },
    ]);
    expect(decodeCart('s2~abc~', SERVICES)[0].quantity).toBe(2);
  });

  it('survives garbage', () => {
    for (const raw of [undefined, '', ';;;', '~~~', 's1', '%%%;s1~~~~;', '🙂']) {
      expect(() => decodeCart(raw, SERVICES)).not.toThrow();
    }
    expect(decodeCart('s1', SERVICES)).toEqual([{ service_id: 's1', quantity: 1, addons: [] }]);
  });

  it('holds at most MAX_BOOKING_ITEMS services', () => {
    const many = Array.from({ length: 10 }, (_, i) => service({ id: `m${i}` }));
    expect(decodeCart(many.map((s) => `${s.id}~1~`).join(';'), many)).toHaveLength(MAX_BOOKING_ITEMS);
  });

  it('enters from one service with the old serviceId / addons / qty params', () => {
    expect(cartFromParams({ serviceId: 's2', qty: '4', addons: '' }, SERVICES)).toEqual([{ service_id: 's2', quantity: 4, addons: [] }]);
    expect(cartFromParams({ serviceId: 's1', addons: 'ad1:2' }, SERVICES)).toEqual([{ service_id: 's1', quantity: 1, addons: [{ addon_id: 'ad1', guests: 2 }] }]);
    // items wins once the cart exists; an unusable items param falls back to the one service.
    expect(cartFromParams({ items: 's1~1~;s2~2~', serviceId: 's1' }, SERVICES)).toHaveLength(2);
    expect(cartFromParams({ items: 'gone~1~', serviceId: 's1' }, SERVICES)).toEqual([{ service_id: 's1', quantity: 1, addons: [] }]);
    expect(cartFromParams({}, SERVICES)).toEqual([]);
  });
});

describe('totals', () => {
  const cart: CartItem[] = [
    { service_id: 's1', quantity: 1, addons: [{ addon_id: 'ad1', guests: 4 }] },
    { service_id: 's2', quantity: 3, addons: [] },
  ];

  it('prices each line like the server and adds them up', () => {
    const lines = cartLines(cart, SERVICES);
    expect(lines.map((l) => l.line_paise)).toEqual([550000 + 4 * 50000, 3 * 150000]);
    expect(cartSubtotal(lines)).toBe(1_200_000);
    expect(cartAddonCount(lines)).toBe(1);
    expect(cartTitle(lines)).toBe('Bridal Classic + Party makeup');
  });

  it('adds up the durations; quantity doesn’t lengthen a service timed once', () => {
    expect(cartDuration(cartLines(cart, SERVICES))).toBe(240);
    expect(cartDuration(cartLines(updateCartItem(cart, 's2', { quantity: 9 }), SERVICES))).toBe(240);
  });

  it('times a service per unit as duration × quantity, and a package once whatever its flag says', () => {
    const perPerson = [BRIDAL, { ...PARTY, duration_per_unit: true }];
    const lines = cartLines(cart, perPerson);
    expect(lines.map((l) => l.minutes)).toEqual([180, 3 * 60]);
    expect(cartDuration(lines)).toBe(360);
    expect(cartDuration(cartLines(updateCartItem(cart, 's2', { quantity: 5 }), perPerson))).toBe(180 + 300);
    // The server never sends true for a package; if it did, a package still takes its duration once.
    expect(cartLines([{ service_id: 's1', quantity: 1, addons: [] }], [{ ...BRIDAL, duration_per_unit: true }])[0].minutes).toBe(180);
  });

  it('describes a per-person time with the total for the quantity', () => {
    const noun = (n: number) => (n === 1 ? 'person' : 'people');
    const timed = { duration_minutes: 40, pricing_unit: 'per_unit', duration_per_unit: true };
    expect(serviceTimeLabel(timed, noun, 5)).toBe('40 min per person · 3 hr 20 min for 5 people');
    expect(serviceTimeLabel(timed, noun)).toBe('40 min per person');
    expect(serviceTimeLabel({ ...timed, duration_per_unit: false }, noun, 5)).toBe('40 min');
  });

  it('labels a per-unit quantity only', () => {
    expect(quantityLabel(3, 'person', true)).toBe('3 people');
    expect(quantityLabel(1, null, false)).toBeUndefined();
  });
});

describe('editing the cart', () => {
  it('adds a service at its minimum, once, never a quoted one', () => {
    const one: CartItem[] = [{ service_id: 's1', quantity: 1, addons: [] }];
    expect(addableServices(SERVICES, one).map((s) => s.id)).toEqual(['s2']);
    const two = addToCart(one, PARTY);
    expect(two[1]).toEqual({ service_id: 's2', quantity: 2, addons: [] });
    expect(addToCart(two, PARTY)).toBe(two);
    expect(addToCart(two, CAKE)).toBe(two);
  });

  it('removes a service but never the last one', () => {
    const two: CartItem[] = [{ service_id: 's1', quantity: 1, addons: [] }, { service_id: 's2', quantity: 2, addons: [] }];
    const one = removeFromCart(two, 's1');
    expect(one.map((i) => i.service_id)).toEqual(['s2']);
    expect(removeFromCart(one, 's2')).toBe(one);
  });

  it('offers nothing more once the cart is full', () => {
    const many = Array.from({ length: MAX_BOOKING_ITEMS + 1 }, (_, i) => service({ id: `m${i}` }));
    const full = many.slice(0, MAX_BOOKING_ITEMS).map((s) => ({ service_id: s.id, quantity: 1, addons: [] }));
    expect(addableServices(many, full)).toEqual([]);
  });
});
