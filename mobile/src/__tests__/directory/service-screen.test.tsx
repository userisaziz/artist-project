import type { ReactElement } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ThemeProvider } from '../../core/theme/theme-provider';
import { transport } from '../../core/api/client';
import type { TransportRequest } from '../../core/api/transport';
import type { ArtistPublic, PublicService } from '../../types/directory/directory';
import { conversationFixture } from '../../mocks/chat/chat';
import { currentToast } from '../../core/toast/toast';
import ServiceScreen from '../../../app/customer/artist/[id]/service/[serviceId]';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  usePathname: () => '/', useIsFocused: () => true,
  useRouter: () => ({ back: jest.fn(), push: mockPush }),
  useLocalSearchParams: () => ({ id: 'a1', serviceId: 's1' }),
}));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('../../context/auth/auth-provider', () => ({
  useAuth: () => ({ user: jest.requireActual('../../mocks/auth/auth').userFixture }),
}));

// Mirrors backend GET /artists/{id} (app/directory/schemas.py).
const pkg: PublicService = {
  id: 's1', name: 'Bridal Mehendi', description: null, price_paise: 350000, duration_minutes: 210, category: null, subcategory: null,
  booking_count: 0, included_items: [], addons: [], photo_url: null, pricing_unit: 'package', quantity_unit: null, min_quantity: 1,
  duration_per_unit: false, fulfilment: 'appointment', details: [], booking_fields: [],
};
const artist = (service: PublicService) => ({
  id: 'a1', business_name: 'Ayesha Mehendi Art', city: 'Bangalore', photo_url: null, categories: [], rating: null, review_count: 0,
  photos: [], services: [service],
} as unknown as ArtistPublic);

const send = jest.spyOn(transport, 'request');
let client: QueryClient;
const wrap = (ui: ReactElement) => render(<QueryClientProvider client={client}><ThemeProvider>{ui}</ThemeProvider></QueryClientProvider>);
function serve(service: PublicService, chat: { status: number; json: unknown }) {
  send.mockImplementation(async (req: TransportRequest) => {
    if (req.method === 'POST' && req.path === '/conversations') return chat;
    return { status: 200, json: artist(service) };
  });
}

beforeEach(() => {
  client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false } } });
  send.mockReset();
  mockPush.mockReset();
});
afterEach(() => client.clear());
afterAll(() => send.mockRestore());

it('a package offers to message the artist about more people, opening the chat with them', async () => {
  serve(pkg, { status: 201, json: conversationFixture({ id: 'conv-9' }) });
  await wrap(<ServiceScreen />);

  await fireEvent.press(await screen.findByRole('button', { name: 'Booking for more people? Message the artist' }));
  await waitFor(() => expect(mockPush).toHaveBeenCalledWith({ pathname: '/customer/chat/[id]', params: { id: 'conv-9' } }));
  expect(send.mock.calls.find(([r]) => r.method === 'POST')?.[0]).toMatchObject({ path: '/conversations', body: { artist_id: 'a1' } });
});

it('says so when the chat can’t be opened', async () => {
  serve(pkg, { status: 503, json: { code: 'service_unavailable', message: 'Service temporarily unavailable. Please try again.' } });
  await wrap(<ServiceScreen />);

  await fireEvent.press(await screen.findByRole('button', { name: 'Booking for more people? Message the artist' }));
  await waitFor(() => expect(currentToast()).toMatchObject({ tone: 'error', title: 'Couldn’t open the chat', body: 'Service temporarily unavailable. Please try again.' }));
  expect(mockPush).not.toHaveBeenCalled();
});

it('a per-unit service picks the people instead, with no message prompt', async () => {
  serve({ ...pkg, pricing_unit: 'per_unit', quantity_unit: 'person' }, { status: 201, json: conversationFixture() });
  await wrap(<ServiceScreen />);

  expect(await screen.findByLabelText('How many people')).toBeTruthy();
  expect(screen.queryByRole('button', { name: /Booking for more people/ })).toBeNull();
});
