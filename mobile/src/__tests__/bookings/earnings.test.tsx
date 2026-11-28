import type { ReactElement } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ThemeProvider } from '../../core/theme/theme-provider';
import { transport } from '../../core/api/client';
import type { TransportRequest } from '../../core/api/transport';
import { EarningsHistory } from '../../components/bookings/EarningsHistory';
import { bookingFixture } from '../../mocks/bookings/bookings';

jest.mock('../../context/auth/auth-provider', () => ({
  useAuth: () => ({ user: jest.requireActual('../../mocks/auth/auth').userFixture }),
}));
jest.mock('expo-router', () => ({ usePathname: () => '/', useRouter: () => ({ back: jest.fn(), push: jest.fn() }) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

jest.setTimeout(20_000);

type Reply = { status: number; json: unknown };
const send = jest.spyOn(transport, 'request');
let client: QueryClient;
const wrap = (ui: ReactElement) => render(<QueryClientProvider client={client}><ThemeProvider>{ui}</ThemeProvider></QueryClientProvider>);

// Mirrors GET /artists/me/earnings?months=12 (newest first; empty months included).
const EARNINGS: Reply = { status: 200, json: { months: [
  { month: '2026-10', bookings: 2, earnings_paise: 990000 },
  { month: '2026-09', bookings: 0, earnings_paise: 0 },
  { month: '2026-08', bookings: 1, earnings_paise: 495000 },
] } };
// This month's bookings (the calendar's range query) and the confirmed ones still to do (scope=upcoming).
const MONTH: Reply = { status: 200, json: { items: [
  bookingFixture({ id: 'b-1', status: 'completed' }),
  bookingFixture({ id: 'b-2', status: 'completed', subtotal_paise: 200000, commission_paise: 20000, artist_earning_paise: 180000 }),
  bookingFixture({ id: 'b-3', status: 'cancelled' }),
], next_cursor: null } };
const UPCOMING: Reply = { status: 200, json: { items: [bookingFixture({ id: 'b-4', artist_earning_paise: 315000 })], next_cursor: null } };

function serve(replies: { earnings?: () => Reply; month?: () => Reply; upcoming?: () => Reply }) {
  send.mockImplementation(async (req: TransportRequest) => {
    if (req.path.startsWith('/artists/me/earnings')) return (replies.earnings ?? (() => EARNINGS))();
    if (req.path.includes('scope=upcoming')) return (replies.upcoming ?? (() => UPCOMING))();
    return (replies.month ?? (() => MONTH))();
  });
}

beforeEach(() => {
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  send.mockReset();
});
afterEach(() => client.clear());
afterAll(() => send.mockRestore());

it('lists earnings month by month with the twelve-month total', async () => {
  serve({});
  await wrap(<EarningsHistory />);

  expect(await screen.findByText('₹14,850')).toBeTruthy();
  expect(screen.getByText('October 2026')).toBeTruthy();
  expect(screen.getByText('2 completed')).toBeTruthy();
  expect(screen.getByText('No completed bookings')).toBeTruthy();
  expect(send.mock.calls.map(([req]) => req.path)).toContain('/artists/me/earnings?months=12');
});

it('splits this month into service value, commission and what was kept, and shows what confirmed bookings will add', async () => {
  serve({});
  await wrap(<EarningsHistory />);

  expect(await screen.findByText('Completed bookings (2)')).toBeTruthy();
  expect(screen.getByText('₹7,500')).toBeTruthy(); // ₹5,500 + ₹2,000, cancelled left out
  expect(screen.getByText('− ₹750')).toBeTruthy();
  expect(screen.getByText('₹6,750')).toBeTruthy();
  expect(await screen.findByText('Confirmed, not completed yet (1)')).toBeTruthy();
  expect(screen.getByText('₹3,150')).toBeTruthy();
});

it('offers a retry when earnings cannot load', async () => {
  serve({ earnings: () => ({ status: 503, json: { code: 'service_unavailable', message: 'Try again in a minute' } }) });
  await wrap(<EarningsHistory />);
  expect(await screen.findByText('Try again in a minute')).toBeTruthy();
  expect(screen.getByRole('button', { name: /try again/i })).toBeTruthy();
});

it('keeps the earnings on screen when a refresh fails, with a retry', async () => {
  let fail = false;
  serve({ earnings: () => (fail ? { status: 503, json: { code: 'service_unavailable', message: 'Try again in a minute' } } : EARNINGS) });
  await wrap(<EarningsHistory />);
  expect(await screen.findByText('₹14,850')).toBeTruthy();

  fail = true;
  await waitFor(() => client.refetchQueries({ queryKey: ['bookings', 'artist'] }));
  expect(await screen.findByText('Couldn’t refresh your earnings. Try again in a minute')).toBeTruthy();
  expect(screen.getByText('₹14,850')).toBeTruthy();

  fail = false;
  await fireEvent.press(screen.getByRole('button', { name: 'Retry earnings' }));
  await waitFor(() => expect(screen.queryByText(/Couldn’t refresh your earnings/)).toBeNull());
});

it('says when the breakdown cannot load without hiding the rest', async () => {
  serve({ month: () => ({ status: 503, json: { code: 'service_unavailable', message: 'Try again in a minute' } }) });
  await wrap(<EarningsHistory />);
  expect(await screen.findByText('Couldn’t load this month. Try again in a minute')).toBeTruthy();
  expect(screen.getByText('₹14,850')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Retry this month' })).toBeTruthy();
});
