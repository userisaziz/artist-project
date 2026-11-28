import type { ReactElement, ReactNode } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ThemeProvider } from '../../core/theme/theme-provider';
import { transport } from '../../core/api/client';
import type { TransportRequest } from '../../core/api/transport';
import { CartProvider } from '../../context/shop/cart-context';
import { ShopHome } from '../../components/shop/ShopHome';
import { CheckoutScreen } from '../../components/shop/CheckoutScreen';
import { CartScreen } from '../../components/shop/CartScreen';
import { ProductDetail } from '../../components/shop/ProductDetail';
import { ShopOrderCard } from '../../components/shop/ShopOrderCard';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { orderFixture, productFixture } from '../../mocks/shop/shop';
import { currentToast, dismissToast } from '../../core/toast/toast';
import { userFixture } from '../../mocks/auth/auth';

jest.mock('../../context/auth/auth-provider', () => ({
  useAuth: () => ({ user: jest.requireActual('../../mocks/auth/auth').userFixture }),
}));
jest.mock('expo-router', () => ({ usePathname: () => '/', useRouter: () => ({ back: jest.fn(), push: jest.fn() }), useIsFocused: () => true }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const send = jest.spyOn(transport, 'request');
let client: QueryClient;
const Providers = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={client}><ThemeProvider><CartProvider>{children}</CartProvider></ThemeProvider></QueryClientProvider>
);
const wrap = (ui: ReactElement) => render(<Providers>{ui}</Providers>);

function serve(routes: Record<string, unknown>) {
  send.mockImplementation(async (req: TransportRequest) => {
    const key = `${req.method} ${req.path}`;
    if (!(key in routes)) throw new Error(`unexpected request ${key}`);
    const route = routes[key];
    return (typeof route === 'function' ? (route as (r: TransportRequest) => unknown)(req) : route) as { status: number; json: unknown };
  });
}

const kit = productFixture({
  id: 'pr-2', name: 'Pastel bridal lip kit', price_paise: 115000, mrp_paise: null,
  seller: { id: 'a2', business_name: 'Meher by Riya', city: 'Mumbai', photo_url: null },
  payment_methods: ['pay_on_delivery', 'pay_before_shipping'],
});

const CART_KEY = `cart:${userFixture.id}`;

beforeEach(async () => {
  client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false } } });
  send.mockReset();
  await AsyncStorage.clear();
});
afterEach(() => { client.clear(); dismissToast(); });
afterAll(() => send.mockRestore());

it('browses, adds to the cart, and checks out with a payment method per artist', async () => {
  const placed: unknown[] = [];
  serve({
    'GET /shop/products': { status: 200, json: { items: [productFixture(), kit], next_cursor: null } },
    'POST /shop/orders': (req: TransportRequest) => {
      placed.push(req.body);
      return { status: 201, json: [orderFixture(), orderFixture({ id: 'o-2', code: 'AT-48214' })] };
    },
  });
  const onPlaced = jest.fn();
  await wrap(<><ShopHome onOpenProduct={jest.fn()} onOpenCart={jest.fn()} /><CheckoutScreen onPlaced={onPlaced} /></>);

  await fireEvent.press(await screen.findByRole('button', { name: 'Add Organic henna cones · 12 pack to cart' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Add Pastel bridal lip kit to cart' }));
  expect(screen.getByRole('button', { name: 'Cart, 2 items' })).toBeTruthy();

  await fireEvent.changeText(screen.getByLabelText('Deliver to'), 'Flat 1204, Koramangala, Bangalore 560034');
  await fireEvent.press(screen.getAllByText('Pay the artist before shipping')[0]);
  await fireEvent.press(screen.getByText('Place 2 orders'));

  await waitFor(() => expect(onPlaced).toHaveBeenCalled());
  expect(placed[0]).toEqual({
    items: [{ product_id: 'pr-1', quantity: 1 }, { product_id: 'pr-2', quantity: 1 }],
    address: 'Flat 1204, Koramangala, Bangalore 560034',
    payment_methods: { a1: 'pay_on_delivery', a2: 'pay_before_shipping' }, // a1 only accepts one: chosen for you
  });
});

it('the cart groups items by artist and changes quantities', async () => {
  serve({ 'GET /shop/products': { status: 200, json: { items: [kit], next_cursor: null } } });
  await wrap(<><ShopHome onOpenProduct={jest.fn()} onOpenCart={jest.fn()} /><CartScreen onCheckout={jest.fn()} /></>);

  await fireEvent.press(await screen.findByRole('button', { name: 'Add Pastel bridal lip kit to cart' }));
  expect(screen.getByText('Shipped by Meher by Riya')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'One more Pastel bridal lip kit' }));
  expect(screen.getByLabelText('2 in cart')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'One less Pastel bridal lip kit' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Remove Pastel bridal lip kit' }));
  expect(screen.getByText('Your cart is empty.')).toBeTruthy();
});

it('keeps the cart on the phone for this account', async () => {
  serve({ 'GET /shop/products': { status: 200, json: { items: [kit], next_cursor: null } } });
  await wrap(<ShopHome onOpenProduct={jest.fn()} onOpenCart={jest.fn()} />);

  await fireEvent.press(await screen.findByRole('button', { name: 'Add Pastel bridal lip kit to cart' }));
  await waitFor(async () => {
    const saved = JSON.parse((await AsyncStorage.getItem(CART_KEY)) ?? '[]');
    expect(saved).toEqual([expect.objectContaining({ quantity: 1, product: expect.objectContaining({ id: 'pr-2' }) })]);
  });
});

it('opening a saved cart re-checks it: new prices, less stock and removed products are applied and told', async () => {
  const gone = productFixture({ id: 'pr-3', name: 'Glitter tattoo kit' });
  await AsyncStorage.setItem(CART_KEY, JSON.stringify([
    { product: productFixture(), quantity: 4 },
    { product: kit, quantity: 1 },
    { product: gone, quantity: 1 },
  ]));
  serve({
    'GET /shop/products/pr-1': { status: 200, json: productFixture({ stock: 2 }) },
    'GET /shop/products/pr-2': { status: 200, json: { ...kit, price_paise: 125000 } },
    'GET /shop/products/pr-3': { status: 404, json: { code: 'not_found', message: 'Product not found' } },
  });
  await wrap(<CartScreen onCheckout={jest.fn()} />);

  expect(await screen.findByText('Pastel bridal lip kit has a new price.')).toBeTruthy();
  expect(screen.getByText('Organic henna cones · 12 pack has fewer left, so the quantity was lowered.')).toBeTruthy();
  expect(screen.getByText('Glitter tattoo kit is no longer available and was removed.')).toBeTruthy();
  expect(screen.getByText('₹1,250')).toBeTruthy();
  expect(screen.getByLabelText('2 in cart')).toBeTruthy();
  expect(screen.queryByText('Glitter tattoo kit')).toBeNull();
  expect(screen.getByText(/shown on your order once it’s placed/)).toBeTruthy();
});

it('says so when the cart can’t be re-checked, and keeps it as it was', async () => {
  await AsyncStorage.setItem(CART_KEY, JSON.stringify([{ product: kit, quantity: 1 }]));
  serve({ 'GET /shop/products/pr-2': { status: 503, json: { code: 'service_unavailable', message: 'Service temporarily unavailable.' } } });
  await wrap(<CartScreen onCheckout={jest.fn()} />);

  expect(await screen.findByText(/Couldn’t check the latest prices and stock/)).toBeTruthy();
  expect(screen.getByText('Pastel bridal lip kit')).toBeTruthy();
});

it('Buy now hands over just that product and leaves the cart alone; the seller row opens their page', async () => {
  serve({
    'GET /shop/products': { status: 200, json: { items: [productFixture()], next_cursor: null } },
    'GET /shop/products/pr-2': { status: 200, json: kit },
  });
  const onBuyNow = jest.fn();
  const onOpenSeller = jest.fn();
  await wrap(<><ShopHome onOpenProduct={jest.fn()} onOpenCart={jest.fn()} /><ProductDetail productId="pr-2" onOpenCart={jest.fn()} onBuyNow={onBuyNow} onOpenSeller={onOpenSeller} /></>);

  await fireEvent.press(await screen.findByRole('button', { name: 'Add Organic henna cones · 12 pack to cart' }));
  await fireEvent.press(await screen.findByRole('button', { name: /^Buy now/ }));
  expect(onBuyNow).toHaveBeenCalledWith('pr-2');
  expect(screen.getByRole('button', { name: 'Cart, 1 items' })).toBeTruthy(); // nothing added
  await fireEvent.press(screen.getByRole('button', { name: 'Sold by Meher by Riya. Open their page' }));
  expect(onOpenSeller).toHaveBeenCalledWith('a2');
});

it('checking out a Buy now product orders just that one', async () => {
  const placed: unknown[] = [];
  serve({
    'GET /shop/products/pr-2': { status: 200, json: kit },
    'POST /shop/orders': (req: TransportRequest) => { placed.push(req.body); return { status: 201, json: [orderFixture()] }; },
  });
  const onPlaced = jest.fn();
  await wrap(<CheckoutScreen buyProductId="pr-2" onPlaced={onPlaced} />);
  await fireEvent.changeText(await screen.findByLabelText('Deliver to'), 'Flat 1204, Koramangala, Bangalore 560034');
  await fireEvent.press(screen.getByText('Pay on delivery'));
  await fireEvent.press(screen.getByText('Place order'));
  await waitFor(() => expect(onPlaced).toHaveBeenCalled());
  expect(placed[0]).toMatchObject({ items: [{ product_id: 'pr-2', quantity: 1 }] });
});

it('Buy now shows an error with a retry when the product can’t load', async () => {
  serve({ 'GET /shop/products/pr-2': { status: 503, json: { code: 'service_unavailable', message: 'Service temporarily unavailable.' } } });
  await wrap(<CheckoutScreen buyProductId="pr-2" onPlaced={jest.fn()} />);

  expect(await screen.findByRole('button', { name: 'Try again' })).toBeTruthy();
});

it('a refused order (stock ran out) says why', async () => {
  serve({
    'GET /shop/products': { status: 200, json: { items: [productFixture()], next_cursor: null } },
    'POST /shop/orders': { status: 409, json: { code: 'conflict', message: 'Only 0 left of Organic henna cones · 12 pack' } },
  });
  await wrap(<><ShopHome onOpenProduct={jest.fn()} onOpenCart={jest.fn()} /><CheckoutScreen onPlaced={jest.fn()} /></>);

  await fireEvent.press(await screen.findByRole('button', { name: 'Add Organic henna cones · 12 pack to cart' }));
  await fireEvent.changeText(screen.getByLabelText('Deliver to'), 'Flat 1204, Koramangala, Bangalore 560034');
  await fireEvent.press(screen.getByText('Place order'));

  expect(await screen.findByText('Only 0 left of Organic henna cones · 12 pack')).toBeTruthy();
});

it('the shop shows an error with a retry when it can’t load', async () => {
  serve({ 'GET /shop/products': { status: 503, json: { code: 'service_unavailable', message: 'Service temporarily unavailable. Please try again.' } } });
  await wrap(<ShopHome onOpenProduct={jest.fn()} onOpenCart={jest.fn()} />);

  expect(await screen.findByText('Service temporarily unavailable. Please try again.')).toBeTruthy();
});

it('the artist confirms an order, then ships it with tracking', async () => {
  serve({
    'POST /artists/me/shop/orders/o-1/confirm': { status: 200, json: orderFixture({ status: 'confirmed' }) },
    'POST /artists/me/shop/orders/o-1/ship': { status: 200, json: orderFixture({ status: 'shipped' }) },
    'GET /artists/me/shop/summary': { status: 200, json: { to_pack: 0, orders_this_month: 1, sales_this_month_paise: 100900, products: 1 } },
  });
  const { rerender } = await wrap(<ShopOrderCard order={orderFixture()} />);

  await fireEvent.press(screen.getByText('Confirm order'));
  await waitFor(() => expect(send.mock.calls.some(([r]) => r.path === '/artists/me/shop/orders/o-1/confirm')).toBe(true));

  await rerender(<Providers><ShopOrderCard order={orderFixture({ status: 'confirmed' })} /></Providers>);
  await fireEvent.changeText(screen.getByLabelText('Tracking (optional)'), 'Delhivery 78294410');
  await fireEvent.press(screen.getByText('Mark shipped'));

  await waitFor(() => {
    const shipped = send.mock.calls.find(([r]) => r.path === '/artists/me/shop/orders/o-1/ship');
    expect(shipped?.[0].body).toEqual({ tracking: 'Delhivery 78294410' });
  });
});

it('the artist cancels an order with a reason for the customer', async () => {
  serve({
    'POST /artists/me/shop/orders/o-1/cancel': { status: 200, json: orderFixture({ status: 'cancelled' }) },
    'GET /artists/me/shop/summary': { status: 200, json: { to_pack: 0, orders_this_month: 1, sales_this_month_paise: 100900, products: 1 } },
  });
  await wrap(<ShopOrderCard order={orderFixture()} />);

  await fireEvent.press(screen.getByRole('button', { name: 'Cancel order' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Keep order' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Cancel order' }));
  expect(screen.getByRole('button', { name: 'Yes, cancel' })).toBeDisabled(); // the customer is owed a reason
  await fireEvent.changeText(screen.getByLabelText('Reason for the customer'), 'Out of stock');
  await fireEvent.press(screen.getByRole('button', { name: 'Yes, cancel' }));

  await waitFor(() => {
    const cancelled = send.mock.calls.find(([r]) => r.path === '/artists/me/shop/orders/o-1/cancel');
    expect(cancelled?.[0].body).toEqual({ reason: 'Out of stock' });
  });
});

it('a refused cancel says why', async () => {
  serve({ 'POST /artists/me/shop/orders/o-1/cancel': { status: 409, json: { code: 'conflict', message: 'This order has shipped' } } });
  await wrap(<ShopOrderCard order={orderFixture()} />);

  await fireEvent.press(screen.getByRole('button', { name: 'Cancel order' }));
  await fireEvent.changeText(screen.getByLabelText('Reason for the customer'), 'Out of stock');
  await fireEvent.press(screen.getByRole('button', { name: 'Yes, cancel' }));
  await waitFor(() => expect(currentToast()).toMatchObject({ tone: 'error', title: 'Couldn’t update the order', body: 'This order has shipped' }));
});
