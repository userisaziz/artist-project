import { safeNotificationLink } from '../../utils/notifications/link';

it('lets an in-app customer path through', () => {
  expect(safeNotificationLink('/customer/booking/b-1', 'customer')).toBe('/customer/booking/b-1');
  expect(safeNotificationLink('/customer/shop/orders/o-1?tab=items', 'customer')).toBe('/customer/shop/orders/o-1?tab=items');
});

it('refuses links outside the area, other schemes and odd paths', () => {
  expect(safeNotificationLink(null, 'customer')).toBeNull();
  expect(safeNotificationLink('/artist/booking/b-1', 'customer')).toBeNull();
  expect(safeNotificationLink('https://evil.example/customer/x', 'customer')).toBeNull();
  expect(safeNotificationLink('/customer//evil.example', 'customer')).toBeNull();
  expect(safeNotificationLink('/customer/<script>', 'customer')).toBeNull();
});
