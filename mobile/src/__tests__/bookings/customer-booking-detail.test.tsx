import type { ReactElement } from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ThemeProvider } from '../../core/theme/theme-provider';
import { transport } from '../../core/api/client';
import type { TransportRequest } from '../../core/api/transport';
import BookingDetail from '../../../app/customer/booking/[id]';
import { bookingFixture, multiItemBookingFixture } from '../../mocks/bookings/bookings';
import { bookingTimeline } from '../../utils/bookings/timeline';

const mockPush = jest.fn();
jest.mock('../../context/auth/auth-provider', () => ({
  useAuth: () => ({ user: jest.requireActual('../../mocks/auth/auth').userFixture }),
}));
jest.mock('expo-router', () => ({ usePathname: () => '/customer', useRouter: () => ({ canGoBack: () => true, back: jest.fn(), push: mockPush }), useLocalSearchParams: () => ({ id: 'b-1' }) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const send = jest.spyOn(transport, 'request');
let client: QueryClient;
const wrap = (ui: ReactElement) => render(<QueryClientProvider client={client}><ThemeProvider>{ui}</ThemeProvider></QueryClientProvider>);
function serve(answer: { status: number; json: unknown }) {
  send.mockImplementation(async (req: TransportRequest) =>
    (req.path === '/bookings/b-1' ? answer : { status: 200, json: { items: [], next_cursor: null } }) as { status: number; json: unknown });
}

beforeEach(() => {
  client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  send.mockReset();
  mockPush.mockReset();
});
afterEach(() => client.clear());
afterAll(() => send.mockRestore());

it('shows the status timeline, opens the artist, and asks support about this booking', async () => {
  serve({ status: 200, json: bookingFixture({ status: 'confirmed' }) });
  await wrap(<BookingDetail />);

  expect(await screen.findByLabelText(/^Requested, /)).toBeTruthy();
  expect(screen.getByLabelText(/^Confirmed, /)).toBeTruthy();
  expect(screen.getByLabelText('Completed, not yet')).toBeTruthy();

  await fireEvent.press(screen.getByRole('button', { name: /^Ayesha Mehendi Art, .*Open their page$/ }));
  expect(mockPush).toHaveBeenCalledWith({ pathname: '/customer/artist/[id]', params: { id: 'a1' } });
  await fireEvent.press(screen.getByRole('button', { name: 'Get help with this booking' }));
  expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/customer/support', params: { bookingId: 'b-1' } });
});

it('offers a retry when the booking cannot be loaded', async () => {
  serve({ status: 500, json: { detail: 'Server error' } });
  await wrap(<BookingDetail />);

  expect(await screen.findByRole('button', { name: 'Try again' })).toBeTruthy();
});

it('a booking cancelled before the artist answered has no confirmed step', () => {
  const steps = bookingTimeline(bookingFixture({ status: 'cancelled', responded_at: null, cancelled_at: '2030-10-30T07:00:00Z' }));
  expect(steps.map((s) => s.key)).toEqual(['requested', 'cancelled']);
  expect(steps[1]).toMatchObject({ at: '2030-10-30T07:00:00Z', ended: true });
});

it('lists every service of a multi-service booking with its own add-ons, answers and the total time', async () => {
  serve({ status: 200, json: multiItemBookingFixture() });
  await wrap(<BookingDetail />);

  const summary = await screen.findByLabelText('Your booking');
  expect(within(summary).getByText('Bridal Classic')).toBeTruthy();
  expect(within(summary).getByText('+ Guest mehendi × 2 guests')).toBeTruthy();
  expect(within(summary).getByText('Party makeup × 2 people')).toBeTruthy();
  expect(within(summary).getByText('Services + add-ons')).toBeTruthy();
  expect(within(summary).getByText('₹9,500')).toBeTruthy();
  expect(screen.getByText('Bridal Classic + 1 more')).toBeTruthy();
  expect(screen.getByText('4 hr')).toBeTruthy();
  expect(screen.getByLabelText('Your details for Bridal Classic')).toBeTruthy();
});

it('shows a booking cached before items existed from its legacy fields', async () => {
  serve({ status: 200, json: { ...bookingFixture({ quantity: 3, quantity_unit: 'person', subtotal_paise: 90000 }), items: undefined } });
  await wrap(<BookingDetail />);

  const summary = await screen.findByLabelText('Your booking');
  expect(within(summary).getByText('Bridal Classic × 3 people')).toBeTruthy();
});
