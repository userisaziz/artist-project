import type { ReactElement } from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ThemeProvider } from '../../core/theme/theme-provider';
import { transport } from '../../core/api/client';
import type { TransportRequest } from '../../core/api/transport';
import type { ArtistPublic, PublicService } from '../../types/directory/directory';
import DateTimeScreen from '../../../app/customer/book/[artistId]';
import { parseQuery } from '../../core/api/query-string';

const mockDismissTo = jest.fn();
let mockParams: Record<string, string> = {};
jest.mock('../../context/auth/auth-provider', () => ({
  useAuth: () => ({ user: jest.requireActual('../../mocks/auth/auth').userFixture }),
}));
jest.mock('expo-router', () => ({
  usePathname: () => '/customer', useRouter: () => ({ canGoBack: () => true, back: jest.fn(), push: jest.fn(), dismissTo: mockDismissTo }),
  useLocalSearchParams: () => mockParams,
}));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

jest.setTimeout(20_000);

const service = (over: Partial<PublicService> = {}): PublicService => ({
  id: 's1', name: 'Bridal Classic', description: null, price_paise: 550000, duration_minutes: 180, booking_count: 0, included_items: [], addons: [],
  photo_url: null, pricing_unit: 'package', quantity_unit: null, min_quantity: 1, duration_per_unit: false, fulfilment: 'appointment', details: [], booking_fields: [],
  category: null, subcategory: null, ...over,
});
const artist = (services: PublicService[]): ArtistPublic => ({
  id: 'a1', business_name: 'Ayesha Mehendi Art', city: 'Bangalore', locality: null, photo_url: null, cover_url: null, photo_urls: [],
  distance_km: null, free_on: null, id_verified: true, categories: [], from_price_paise: 550000, rating: null, review_count: 0, bio: null,
  photos: [], member_since: null, completed_bookings: 0, hours: [], travel_radius_km: null, experience_years: null, languages: [],
  next_free_date: null, reply_minutes: null, services,
});

const send = jest.spyOn(transport, 'request');
let client: QueryClient;
const wrap = (ui: ReactElement) => render(<QueryClientProvider client={client}><ThemeProvider>{ui}</ThemeProvider></QueryClientProvider>);
function serve(answer: { status: number; json: unknown } | 'never') {
  send.mockImplementation((req: TransportRequest) => {
    if (req.path === '/artists/a1') return answer === 'never' ? new Promise(() => undefined) : Promise.resolve(answer);
    return Promise.resolve({ status: 200, json: { date: '2030-01-01', slots: [] } }); // availability
  });
}

beforeEach(() => {
  client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  send.mockReset();
  mockDismissTo.mockReset();
  mockParams = { artistId: 'a1', serviceId: 's1' };
});
afterEach(() => client.clear());
afterAll(() => send.mockRestore());

it('shows the service and asks for a time once the artist loads', async () => {
  serve({ status: 200, json: artist([service()]) });
  await wrap(<DateTimeScreen />);

  expect(await screen.findByText(/^Bridal Classic · .+ with Ayesha Mehendi Art$/)).toBeTruthy();
  expect(screen.getByText('Pick a time')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Continue' })).toBeDisabled();
});

it('shows a loading state while the artist loads', async () => {
  serve('never');
  await wrap(<DateTimeScreen />);

  expect(screen.getByLabelText('Loading the artist')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Continue' })).toBeNull();
});

it('explains a service that is gone and goes back to the artist', async () => {
  mockParams = { artistId: 'a1', serviceId: 'gone' };
  serve({ status: 200, json: artist([service()]) });
  await wrap(<DateTimeScreen />);

  expect(await screen.findByText('This service can’t be booked')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Continue' })).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Back to Ayesha Mehendi Art' }));
  expect(mockDismissTo).toHaveBeenCalledWith({ pathname: '/customer/artist/[id]', params: { id: 'a1' } });
});

it('a made-to-order service is quoted, not booked by slot', async () => {
  serve({ status: 200, json: artist([service({ fulfilment: 'made_to_order' })]) });
  await wrap(<DateTimeScreen />);

  expect(await screen.findByText('This service can’t be booked')).toBeTruthy();
});

it('offers a retry when the artist cannot be loaded', async () => {
  serve({ status: 500, json: { detail: 'Server error' } });
  await wrap(<DateTimeScreen />);

  expect(await screen.findByRole('button', { name: 'Try again' })).toBeTruthy();
});

it('finds slots that fit every service in the cart and shows them with the total time', async () => {
  mockParams = { artistId: 'a1', items: 's1~1~;s2~2~' };
  serve({ status: 200, json: artist([service(), service({ id: 's2', name: 'Party makeup', price_paise: 150000, duration_minutes: 60, pricing_unit: 'per_unit', quantity_unit: 'person', min_quantity: 1 })]) });
  await wrap(<DateTimeScreen />);

  expect(await screen.findByText('Bridal Classic + Party makeup · 4 hr with Ayesha Mehendi Art')).toBeTruthy();
  expect(screen.getByText('₹8,500')).toBeTruthy(); // ₹5,500 + 2 × ₹1,500
  const calls = send.mock.calls.map(([r]) => parseQuery(r.path)).filter((q) => q.path === '/artists/a1/availability');
  expect(calls.length).toBeGreaterThan(0);
  expect(calls.every((q) => q.all.service_id?.join(',') === 's1,s2')).toBe(true);
});

it('times a per-person service by its quantity and asks for slots with the quantities in step with the services', async () => {
  mockParams = { artistId: 'a1', items: 's1~1~;s2~5~' };
  const party = service({ id: 's2', name: 'Party makeup', price_paise: 150000, duration_minutes: 40, pricing_unit: 'per_unit', quantity_unit: 'person', min_quantity: 1, duration_per_unit: true });
  serve({ status: 200, json: artist([service(), party]) });
  await wrap(<DateTimeScreen />);

  expect(await screen.findByText('Bridal Classic + Party makeup · 6 hr 20 min with Ayesha Mehendi Art')).toBeTruthy(); // 180 + 5 × 40
  const calls = send.mock.calls.map(([r]) => parseQuery(r.path)).filter((q) => q.path === '/artists/a1/availability');
  expect(calls.length).toBeGreaterThan(0);
  expect(calls.every((q) => q.all.service_id?.join(',') === 's1,s2' && q.all.quantity?.join(',') === '1,5')).toBe(true);
});

it('drops a made-to-order service from the cart but keeps the rest', async () => {
  mockParams = { artistId: 'a1', items: 's1~1~;s9~1~' };
  serve({ status: 200, json: artist([service(), service({ id: 's9', name: 'Cake', fulfilment: 'made_to_order' })]) });
  await wrap(<DateTimeScreen />);

  expect(await screen.findByText(/^Bridal Classic · 3 hr with/)).toBeTruthy();
});
