import type { ReactElement } from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ThemeProvider } from '../../core/theme/theme-provider';
import { transport } from '../../core/api/client';
import type { TransportRequest } from '../../core/api/transport';
import HelpAndSupport from '../../../app/customer/support/index';
import { bookingFixture } from '../../mocks/bookings/bookings';

let mockParams: Record<string, string> = {};
jest.mock('../../context/auth/auth-provider', () => ({
  useAuth: () => ({ user: jest.requireActual('../../mocks/auth/auth').userFixture }),
}));
jest.mock('expo-router', () => ({ usePathname: () => '/customer', useRouter: () => ({ canGoBack: () => true, back: jest.fn(), push: jest.fn() }), useLocalSearchParams: () => mockParams }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const past = Array.from({ length: 5 }, (_, i) => bookingFixture({ id: `b-${i}`, service_name: `Service ${i}`, start_at: `2026-0${i + 1}-10T05:30:00Z`, status: 'completed' }));

const send = jest.spyOn(transport, 'request');
let client: QueryClient;
const wrap = (ui: ReactElement) => render(<QueryClientProvider client={client}><ThemeProvider>{ui}</ThemeProvider></QueryClientProvider>);
function serve(bookingsStatus = 200) {
  send.mockImplementation(async (req: TransportRequest) => {
    if (req.path.startsWith('/bookings?')) {
      if (bookingsStatus !== 200) return { status: bookingsStatus, json: { detail: 'Server error' } };
      return { status: 200, json: { items: req.path.includes('scope=past') ? past : [], next_cursor: null } };
    }
    return { status: 200, json: { items: [], next_cursor: null } }; // tickets
  });
}
const chipLabels = () => screen.queryAllByText(/^Service \d · /).map((n) => n.props.children as string);

beforeEach(() => {
  client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  send.mockReset();
  mockParams = {};
});
afterEach(() => client.clear());
afterAll(() => send.mockRestore());

it('offers the newest three bookings, and more on "Show more bookings"', async () => {
  serve();
  await wrap(<HelpAndSupport />);

  await screen.findByText(/^Service 4 · /);
  expect(chipLabels()).toHaveLength(3);
  await fireEvent.press(screen.getByRole('button', { name: 'Show more bookings' }));
  expect(chipLabels()).toHaveLength(5);
  expect(screen.queryByRole('button', { name: 'Show more bookings' })).toBeNull();
});

it('opened from "Get help" on a booking, that booking is listed first and picked', async () => {
  mockParams = { bookingId: 'b-0' };
  serve();
  await wrap(<HelpAndSupport />);

  await screen.findByText(/^Service 0 · /);
  expect(chipLabels()[0]).toMatch(/^Service 0 · /);
  expect(screen.getByText('What happened?')).toBeTruthy(); // a booking is already chosen
});

it('says the bookings couldn’t load and offers a retry, keeping "My account"', async () => {
  serve(500);
  await wrap(<HelpAndSupport />);

  expect(await screen.findByText('Your bookings couldn’t load, so they aren’t listed here.')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();
  expect(screen.getByText('My account')).toBeTruthy();
});
