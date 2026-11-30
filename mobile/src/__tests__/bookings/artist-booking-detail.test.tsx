import type { ReactElement } from 'react';
import { Alert, Linking } from 'react-native';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ThemeProvider } from '../../core/theme/theme-provider';
import { transport } from '../../core/api/client';
import type { TransportRequest } from '../../core/api/transport';
import { ArtistBookingDetail } from '../../components/bookings/ArtistBookingDetail';
import { bookingFixture, multiItemBookingFixture } from '../../mocks/bookings/bookings';
import { currentToast, dismissToast } from '../../core/toast/toast';

jest.mock('../../context/auth/auth-provider', () => ({
  useAuth: () => ({ user: jest.requireActual('../../mocks/auth/auth').userFixture }),
}));
jest.mock('expo-router', () => ({ usePathname: () => '/', useRouter: () => ({ back: jest.fn(), push: jest.fn() }), useIsFocused: () => true }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

jest.setTimeout(20_000);

const DETAIL = 'GET /artists/me/bookings/b-1';
const send = jest.spyOn(transport, 'request');
let client: QueryClient;
const wrap = (ui: ReactElement) => render(<QueryClientProvider client={client}><ThemeProvider>{ui}</ThemeProvider></QueryClientProvider>);

function serve(routes: Record<string, unknown>) {
  send.mockImplementation(async (req: TransportRequest) => {
    const key = `${req.method} ${req.path}`;
    if (!(key in routes)) return { status: 200, json: { items: [], next_cursor: null } }; // list refetches after a write
    const route = routes[key];
    return (typeof route === 'function' ? (route as (r: TransportRequest) => unknown)(req) : route) as { status: number; json: unknown };
  });
}

beforeEach(() => {
  client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false } } });
  send.mockReset();
});
afterEach(() => { client.clear(); dismissToast(); });
afterAll(() => send.mockRestore());

it('shows a confirmed booking with what the artist earns; Mark completed waits for the start', async () => {
  serve({ [DETAIL]: { status: 200, json: bookingFixture() } });
  const onMessage = jest.fn();
  await wrap(<ArtistBookingDetail bookingId="b-1" onMessage={onMessage} isOpeningChat={false} />);

  expect(await screen.findByText('Booking AT-10427')).toBeTruthy();
  expect(screen.getByText('Priya Sharma')).toBeTruthy();
  expect(screen.getByText('12 Residency Rd, Bangalore')).toBeTruthy();
  expect(screen.getByText('Gate code 4411')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Mark completed' })).toBeDisabled();

  await fireEvent.press(screen.getByRole('button', { name: 'Message customer' }));
  expect(onMessage).toHaveBeenCalled();
});

it('shows what to collect, the commission and the earning, and opens directions to the address', async () => {
  const opened = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
  serve({ [DETAIL]: { status: 200, json: bookingFixture() } });
  await wrap(<ArtistBookingDetail bookingId="b-1" onMessage={jest.fn()} isOpeningChat={false} />);

  expect(await screen.findByText('Collect from the customer')).toBeTruthy();
  expect(screen.getAllByText('₹5,500')).toHaveLength(2); // booking total and what to collect
  expect(screen.getByText('− ₹550')).toBeTruthy();
  expect(screen.getByText('₹4,950')).toBeTruthy();

  await fireEvent.press(screen.getByRole('button', { name: 'Directions to 12 Residency Rd, Bangalore' }));
  expect(opened).toHaveBeenCalledWith(expect.stringContaining(encodeURIComponent('12 Residency Rd, Bangalore')));
  opened.mockRestore();
});

it('falls back to the browser when no maps app takes the link, and says so when nothing opens', async () => {
  const opened = jest.spyOn(Linking, 'openURL').mockRejectedValue(new Error('No app can open this link'));
  serve({ [DETAIL]: { status: 200, json: bookingFixture() } });
  await wrap(<ArtistBookingDetail bookingId="b-1" onMessage={jest.fn()} isOpeningChat={false} />);

  await fireEvent.press(await screen.findByRole('button', { name: /^Directions to/ }));
  await waitFor(() => expect(opened).toHaveBeenCalledTimes(2));
  expect(opened).toHaveBeenLastCalledWith(expect.stringContaining('https://www.google.com/maps/search/'));
  await waitFor(() => expect(currentToast()).toMatchObject({ tone: 'error', title: 'Couldn’t open maps' }));
  opened.mockRestore();
});

type AlertButton = { text?: string; onPress?: () => void };
const pressInAlert = (alert: jest.SpyInstance, text: string) =>
  (alert.mock.calls.at(-1)?.[2] as AlertButton[]).find((b) => b.text === text)?.onPress?.();

it('asks before marking a booking completed', async () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  const complete = jest.fn(() => ({ status: 200, json: bookingFixture({ start_at: '2020-01-01T05:30:00Z', status: 'completed' }) }));
  serve({ [DETAIL]: { status: 200, json: bookingFixture({ start_at: '2020-01-01T05:30:00Z' }) }, 'POST /artists/me/bookings/b-1/complete': complete });
  await wrap(<ArtistBookingDetail bookingId="b-1" onMessage={jest.fn()} isOpeningChat={false} />);

  await fireEvent.press(await screen.findByRole('button', { name: 'Mark completed' }));
  expect(alert).toHaveBeenCalledWith('Mark this booking completed?', expect.stringContaining('Priya Sharma'), expect.any(Array));
  await act(async () => { pressInAlert(alert, 'Not yet'); });
  expect(complete).not.toHaveBeenCalled();

  await fireEvent.press(screen.getByRole('button', { name: 'Mark completed' }));
  await act(async () => { pressInAlert(alert, 'Mark completed'); });
  await waitFor(() => expect(complete).toHaveBeenCalledTimes(1));
  alert.mockRestore();
});

it('shows why a confirmed completion failed', async () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  serve({
    [DETAIL]: { status: 200, json: bookingFixture({ start_at: '2020-01-01T05:30:00Z' }) },
    'POST /artists/me/bookings/b-1/complete': { status: 409, json: { code: 'conflict', message: 'This booking was cancelled' } },
  });
  await wrap(<ArtistBookingDetail bookingId="b-1" onMessage={jest.fn()} isOpeningChat={false} />);

  await fireEvent.press(await screen.findByRole('button', { name: 'Mark completed' }));
  await act(async () => { pressInAlert(alert, 'Mark completed'); });
  expect(await screen.findByText('This booking was cancelled')).toBeTruthy();
  alert.mockRestore();
});

it('accepts a request from its page', async () => {
  serve({
    [DETAIL]: { status: 200, json: bookingFixture({ status: 'requested', responded_at: null }) },
    'POST /artists/me/bookings/b-1/accept': { status: 200, json: bookingFixture() },
  });
  await wrap(<ArtistBookingDetail bookingId="b-1" onMessage={jest.fn()} isOpeningChat={false} />);

  await fireEvent.press(await screen.findByRole('button', { name: 'Accept Priya Sharma' }));

  expect(await screen.findByRole('button', { name: 'Mark completed' })).toBeTruthy();
});

it('offers a retry when the booking cannot be loaded', async () => {
  serve({ [DETAIL]: { status: 404, json: { code: 'not_found', message: 'Booking not found' } } });
  await wrap(<ArtistBookingDetail bookingId="b-1" onMessage={jest.fn()} isOpeningChat={false} />);

  expect(await screen.findByText('Booking not found')).toBeTruthy();
  expect(screen.getByRole('button', { name: /try again/i })).toBeTruthy();
});

it('shows each service of a multi-service booking, its add-ons and answers, and the total time', async () => {
  serve({ [DETAIL]: { status: 200, json: multiItemBookingFixture() } });
  await wrap(<ArtistBookingDetail bookingId="b-1" onMessage={jest.fn()} isOpeningChat={false} />);

  expect(await screen.findByText('Bridal Classic')).toBeTruthy();
  expect(screen.getByText('Service 1')).toBeTruthy();
  expect(screen.getByText('Party makeup × 2 people')).toBeTruthy();
  expect(screen.getByText('Guest mehendi × 2')).toBeTruthy();
  expect(screen.getByText('4 hr')).toBeTruthy();
  expect(screen.getByLabelText('From the customer: Bridal Classic')).toBeTruthy();
  // Each service's own time, the per-person one for its people.
  expect(screen.getByText('3 hr')).toBeTruthy();
  expect(screen.getByText('1 hr for 2 people')).toBeTruthy();
});

it('a multi-service request card names every service', async () => {
  serve({ [DETAIL]: { status: 200, json: multiItemBookingFixture({ status: 'requested', expires_at: '2099-01-01T00:00:00Z' }) } });
  await wrap(<ArtistBookingDetail bookingId="b-1" onMessage={jest.fn()} isOpeningChat={false} />);

  expect(await screen.findByText('2 services')).toBeTruthy();
  expect(screen.getByText('Bridal Classic + Party makeup × 2 people')).toBeTruthy();
});
