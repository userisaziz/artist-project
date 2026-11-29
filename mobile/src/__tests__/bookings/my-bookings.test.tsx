import type { ReactElement } from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ThemeProvider } from '../../core/theme/theme-provider';
import { transport } from '../../core/api/client';
import type { TransportRequest } from '../../core/api/transport';
import CustomerBookings from '../../../app/customer/bookings';
import { bookingFixture } from '../../mocks/bookings/bookings';

const mockPush = jest.fn();
const mockBack = jest.fn();
jest.mock('../../context/auth/auth-provider', () => ({
  useAuth: () => ({ user: jest.requireActual('../../mocks/auth/auth').userFixture }),
}));
jest.mock('expo-router', () => ({ usePathname: () => '/customer', useRouter: () => ({ canGoBack: () => true, back: mockBack, push: mockPush }) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const send = jest.spyOn(transport, 'request');
let client: QueryClient;
const wrap = (ui: ReactElement) => render(<QueryClientProvider client={client}><ThemeProvider>{ui}</ThemeProvider></QueryClientProvider>);
function serve(answer: { status: number; json: unknown }) {
  send.mockImplementation(async (req: TransportRequest) =>
    (req.path.startsWith('/bookings?') ? answer : { status: 200, json: {} }) as { status: number; json: unknown });
}

beforeEach(() => {
  client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  send.mockReset();
  mockPush.mockReset();
  mockBack.mockReset();
});
afterEach(() => client.clear());
afterAll(() => send.mockRestore());

it('lists the bookings, opens one, and goes back to Profile', async () => {
  serve({ status: 200, json: { items: [bookingFixture()], next_cursor: null } });
  await wrap(<CustomerBookings />);

  await fireEvent.press(await screen.findByText('Bridal Classic'));
  expect(mockPush).toHaveBeenCalledWith({ pathname: '/customer/booking/[id]', params: { id: 'b-1' } });
  await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
  expect(mockBack).toHaveBeenCalled();
});

it('shows the error with a retry when the list cannot load', async () => {
  serve({ status: 500, json: { detail: 'Server error' } });
  await wrap(<CustomerBookings />);

  expect(await screen.findByRole('button', { name: 'Try again' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Back' })).toBeTruthy();
});
