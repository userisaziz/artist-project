import type { ReactElement } from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ThemeProvider } from '../../core/theme/theme-provider';
import { transport } from '../../core/api/client';
import { parseQuery } from '../../core/api/query-string';
import type { TransportRequest } from '../../core/api/transport';
import type { ArtistPublic, PublicService } from '../../types/directory/directory';
import type { FieldDef } from '../../types/catalog/catalog';
import ReviewAndPay from '../../../app/customer/book/review';

const mockReplace = jest.fn();
const mockSetParams = jest.fn();
const mockDismissTo = jest.fn();
let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => ({
  usePathname: () => '/',
  useRouter: () => ({ back: jest.fn(), push: jest.fn(), replace: mockReplace, setParams: mockSetParams, dismissTo: mockDismissTo }),
  useLocalSearchParams: () => mockParams,
}));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('../../context/auth/auth-provider', () => ({
  useAuth: () => ({ user: jest.requireActual('../../mocks/auth/auth').userFixture }),
}));

jest.setTimeout(20_000);

const START = '2026-12-05T05:30:00Z';
const BRIDE: FieldDef = { key: 'bride_name', label: "Bride's name", scope: 'booking', type: 'text', required: true, options: [], min: null, max: null, unit: null, help: null };
const OCCASION: FieldDef = { ...BRIDE, key: 'occasion', label: 'Occasion' };

// Mirrors backend GET /artists/{id} (app/directory/schemas.py).
const bridal: PublicService = {
  id: 's1', name: 'Bridal Mehendi', description: null, price_paise: 350000, duration_minutes: 210, photo_url: null,
  category: { id: 1, name: 'Mehendi' }, subcategory: { id: 2, name: 'Bridal' }, booking_count: 0, included_items: [],
  addons: [
    { id: 'ad1', name: 'Guest mehendi', price_paise: 50000, per_person: true },
    { id: 'ad2', name: 'Organic henna upgrade', price_paise: 40000, per_person: false },
  ],
  pricing_unit: 'package', quantity_unit: null, min_quantity: 1, fulfilment: 'appointment', details: [], booking_fields: [],
} as unknown as PublicService;
const arabic = { ...bridal, id: 's2', name: 'Arabic Mehendi', price_paise: 150000, duration_minutes: 60, addons: [{ id: 'ad3', name: 'Glitter', price_paise: 20000, per_person: false }] };
const cake = { ...bridal, id: 's3', name: 'Mehendi cake', fulfilment: 'made_to_order' as const, addons: [] };
let services: PublicService[] = [];
const artist = () => ({
  id: 'a1', business_name: 'Ayesha Mehendi Art', city: 'Bangalore', photo_url: null, cover_url: null,
  categories: [{ id: 1, name: 'Mehendi' }], from_price_paise: 150000, rating: 4.9, review_count: 86, bio: null, photos: [], services,
} as unknown as ArtistPublic);

const send = jest.spyOn(transport, 'request');
const bodies: unknown[] = [];
/** service_id lists of every availability call; `fits` decides (from them and the aligned quantities) whether the
 *  chosen start is still open. */
const checks: string[][] = [];
let fits: (ids: string[], quantities: string[]) => boolean = () => true;
let client: QueryClient;
const wrap = (ui: ReactElement) => render(<QueryClientProvider client={client}><ThemeProvider>{ui}</ThemeProvider></QueryClientProvider>);
const fillAddress = () => fireEvent.changeText(screen.getByPlaceholderText('House, street and area'), '12 MG Road, Bangalore');

beforeEach(() => {
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  send.mockReset();
  bodies.length = 0;
  checks.length = 0;
  fits = () => true;
  mockReplace.mockReset();
  mockSetParams.mockReset();
  mockDismissTo.mockReset();
  services = [bridal, arabic, cake];
  mockParams = { artistId: 'a1', serviceId: 's1', startAt: START, addons: 'ad1:4,ad2:1' };
  send.mockImplementation(async (req: TransportRequest) => {
    const { path, query, all } = parseQuery(req.path);
    if (req.method === 'GET' && path === '/artists/a1') return { status: 200, json: artist() };
    if (path === '/artists/a1/availability') {
      const ids = all.service_id ?? [];
      checks.push(ids);
      return { status: 200, json: { date: query.date, slots: [{ start_at: START, available: fits(ids, all.quantity ?? []) }] } };
    }
    if (req.method === 'POST' && path === '/bookings') { bodies.push(req.body); return { status: 201, json: { id: 'b1' } }; }
    if (path === '/users/me/addresses') return { status: 200, json: [] };
    return { status: 200, json: {} };
  });
});
afterEach(() => client.clear());
afterAll(() => send.mockRestore());

describe('one service, entered from Service detail', () => {
  it('lists the package and each add-on like a cart, and a removed add-on leaves the total and the request', async () => {
    services = [bridal];
    await wrap(<ReviewAndPay />);
    const summary = await screen.findByLabelText('Your booking');
    expect(within(summary).getByText('Bridal Mehendi')).toBeTruthy();
    expect(within(summary).getByText('+ Guest mehendi × 4 guests')).toBeTruthy();
    expect(within(summary).getByText('+ Organic henna upgrade')).toBeTruthy();
    expect(within(summary).getByText('₹5,900')).toBeTruthy(); // ₹3,500 + 4 × ₹500 + ₹400
    expect(screen.queryByRole('button', { name: /^Remove Bridal Mehendi/ })).toBeNull(); // the last service stays

    await fireEvent.press(screen.getByRole('button', { name: 'Remove Organic henna upgrade' }));
    expect(within(summary).queryByText('+ Organic henna upgrade')).toBeNull();
    expect(within(summary).getByText('₹5,500')).toBeTruthy();
    expect(mockSetParams).toHaveBeenLastCalledWith({ items: 's1~1~ad1:4' });

    await fillAddress();
    await fireEvent.press(screen.getByRole('button', { name: 'Request booking' }));
    await waitFor(() => expect(bodies).toHaveLength(1));
    expect(bodies[0]).toEqual({
      artist_id: 'a1', start_at: START, address: '12 MG Road, Bangalore', note: null,
      items: [{ service_id: 's1', quantity: 1, addons: [{ addon_id: 'ad1', guests: 4 }], answers: {} }],
    });
  });

  it('adds an add-on from the review step', async () => {
    services = [bridal];
    await wrap(<ReviewAndPay />);
    await fireEvent.press(await screen.findByRole('button', { name: 'Remove Guest mehendi × 4 guests' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Remove Organic henna upgrade' }));
    expect(screen.getByText('No add-ons picked.')).toBeTruthy();

    await fireEvent.press(screen.getByRole('button', { name: 'Add add-ons for Bridal Mehendi' }));
    await fireEvent.press(screen.getByRole('checkbox', { name: /Organic henna upgrade/ }));
    expect(screen.getByText('+ Organic henna upgrade')).toBeTruthy();
    expect(mockSetParams).toHaveBeenLastCalledWith({ items: 's1~1~ad2:1' });
  });

  it('asks the service’s booking questions and sends the answers with the quantity, which stays editable', async () => {
    services = [{ ...bridal, pricing_unit: 'per_unit', quantity_unit: 'person', min_quantity: 2, price_paise: 30000, booking_fields: [BRIDE], addons: [] }];
    mockParams = { artistId: 'a1', serviceId: 's1', startAt: START, addons: '', qty: '3' };
    await wrap(<ReviewAndPay />);
    const summary = await screen.findByLabelText('Your booking');
    expect(within(summary).getByText('Bridal Mehendi × 3 people')).toBeTruthy();
    expect(within(summary).getAllByText('₹900').length).toBeGreaterThan(0); // 3 × ₹300
    await fireEvent.press(screen.getByRole('button', { name: 'More people' }));
    expect(within(summary).getByText('Bridal Mehendi × 4 people')).toBeTruthy();
    expect(mockSetParams).toHaveBeenLastCalledWith({ items: 's1~4~' });

    await fillAddress();
    await fireEvent.press(screen.getByRole('button', { name: 'Request booking' }));
    expect(await screen.findByText("“Bride's name” is required")).toBeTruthy();
    expect(bodies).toHaveLength(0);

    await fireEvent.changeText(screen.getByLabelText("Bride's name"), 'Sara');
    await fireEvent.press(screen.getByRole('button', { name: 'Request booking' }));
    await waitFor(() => expect(bodies[0]).toMatchObject({ items: [{ service_id: 's1', quantity: 4, answers: { bride_name: 'Sara' } }] }));
  });

  it('times a per-person service by the quantity and re-checks the start when more people are added', async () => {
    services = [{ ...bridal, pricing_unit: 'per_unit', quantity_unit: 'person', min_quantity: 1, duration_minutes: 40, duration_per_unit: true, addons: [] }];
    fits = (_ids, quantities) => Number(quantities[0]) < 5;
    mockParams = { artistId: 'a1', serviceId: 's1', startAt: START, addons: '', qty: '4' };
    await wrap(<ReviewAndPay />);
    const summary = await screen.findByLabelText('Your booking');
    expect(within(summary).getByText('40 min per person · 2 hr 40 min for 4 people')).toBeTruthy();
    expect(within(summary).getByText('2 hr 40 min')).toBeTruthy(); // Total time
    await waitFor(() => expect(screen.getByRole('button', { name: 'Request booking' })).toBeEnabled());

    await fireEvent.press(screen.getByRole('button', { name: 'More people' }));
    expect(within(summary).getByText('40 min per person · 3 hr 20 min for 5 people')).toBeTruthy();
    expect(await screen.findByText(/no longer fits/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Request booking' })).toBeDisabled();
    expect(screen.getByText(/ · 3 hr 20 min$/)).toBeTruthy(); // the booking's new length up top
  });

  it('explains a service that can’t be booked any more', async () => {
    mockParams = { artistId: 'a1', serviceId: 's3', startAt: START };
    await wrap(<ReviewAndPay />);
    expect(await screen.findByText('This service can’t be booked')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Request booking' })).toBeNull();
  });

  it('offers a retry when the artist can’t be loaded', async () => {
    send.mockImplementation(async () => ({ status: 500, json: { detail: 'Server error' } }));
    await wrap(<ReviewAndPay />);
    expect(await screen.findByRole('button', { name: 'Try again' })).toBeTruthy();
  });
});

describe('several services in one booking', () => {
  it('adds a second service from the sheet: both lines, the whole price, the total time and both in the request', async () => {
    mockParams = { artistId: 'a1', items: 's1~1~ad2:1', startAt: START };
    await wrap(<ReviewAndPay />);
    await screen.findByLabelText('Your booking');
    expect(screen.getByText(/ · 3 hr 30 min$/)).toBeTruthy(); // the chosen start and the booking's length

    await fireEvent.press(screen.getByRole('button', { name: 'Add another service' }));
    // Only what can still be added: not the one in the cart, not a quoted (made-to-order) one.
    expect(screen.getByRole('button', { name: 'Add Arabic Mehendi' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Add Mehendi cake' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Add Bridal Mehendi' })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Add Arabic Mehendi' }));

    const summary = screen.getByLabelText('Your booking');
    expect(within(summary).getByText('Arabic Mehendi')).toBeTruthy();
    expect(within(summary).getByText('2 services')).toBeTruthy();
    expect(within(summary).getByText('₹5,400')).toBeTruthy(); // ₹3,500 + ₹400 + ₹1,500
    expect(within(summary).getByText('4 hr 30 min')).toBeTruthy(); // 210 + 60 minutes
    expect(mockSetParams).toHaveBeenLastCalledWith({ items: 's1~1~ad2:1;s2~1~' });
    // The chosen start is checked again for both services together.
    await waitFor(() => expect(checks).toContainEqual(['s1', 's2']));
    expect(screen.queryByRole('button', { name: 'Add another service' })).toBeNull(); // nothing left to add

    await fillAddress();
    await fireEvent.press(screen.getByRole('button', { name: 'Request booking' }));
    await waitFor(() => expect(bodies).toHaveLength(1));
    expect(bodies[0]).toMatchObject({
      artist_id: 'a1', start_at: START,
      items: [
        { service_id: 's1', quantity: 1, addons: [{ addon_id: 'ad2', guests: 1 }] },
        { service_id: 's2', quantity: 1, addons: [] },
      ],
    });
    expect(bodies[0]).not.toHaveProperty('service_id');
  });

  it('“Goes well with” adds into the booking instead of leaving it', async () => {
    mockParams = { artistId: 'a1', items: 's1~1~', startAt: START };
    await wrap(<ReviewAndPay />);
    expect(await screen.findByRole('header', { name: 'Goes well with' })).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Add Arabic Mehendi to the booking, ₹1,500' }));
    expect(within(screen.getByLabelText('Your booking')).getByText('Arabic Mehendi')).toBeTruthy();
    expect(screen.queryByRole('header', { name: 'Goes well with' })).toBeNull();
  });

  it('removes a service, edits each one’s add-ons on its own, and keeps the last one', async () => {
    mockParams = { artistId: 'a1', items: 's1~1~ad2:1;s2~1~', startAt: START };
    await wrap(<ReviewAndPay />);
    await screen.findByLabelText('Your booking');

    await fireEvent.press(screen.getByRole('button', { name: 'Add add-ons for Arabic Mehendi' }));
    await fireEvent.press(screen.getByRole('checkbox', { name: /Glitter/ }));
    expect(screen.getByText('+ Glitter')).toBeTruthy();
    expect(screen.getByText('+ Organic henna upgrade')).toBeTruthy();
    expect(mockSetParams).toHaveBeenLastCalledWith({ items: 's1~1~ad2:1;s2~1~ad3:1' });

    await fireEvent.press(screen.getByRole('button', { name: 'Remove Bridal Mehendi from the booking' }));
    expect(screen.queryByText('+ Organic henna upgrade')).toBeNull();
    expect(mockSetParams).toHaveBeenLastCalledWith({ items: 's2~1~ad3:1' });
    expect(screen.queryByRole('button', { name: /from the booking$/ })).toBeNull();
  });

  it('asks each service’s questions under its own name and sends the answers per item', async () => {
    services = [{ ...bridal, booking_fields: [BRIDE] }, { ...arabic, booking_fields: [OCCASION] }];
    mockParams = { artistId: 'a1', items: 's1~1~;s2~1~', startAt: START };
    await wrap(<ReviewAndPay />);
    expect(await screen.findByRole('header', { name: 'For the artist' })).toBeTruthy();

    await fillAddress();
    await fireEvent.changeText(screen.getByLabelText("Bride's name"), 'Sara');
    await fireEvent.press(screen.getByRole('button', { name: 'Request booking' }));
    expect(await screen.findByText('“Occasion” is required')).toBeTruthy();
    expect(bodies).toHaveLength(0);

    await fireEvent.changeText(screen.getByLabelText('Occasion'), 'Sangeet');
    await fireEvent.press(screen.getByRole('button', { name: 'Request booking' }));
    await waitFor(() => expect(bodies[0]).toMatchObject({
      items: [{ service_id: 's1', answers: { bride_name: 'Sara' } }, { service_id: 's2', answers: { occasion: 'Sangeet' } }],
    }));
  });

  it('when the longer booking no longer fits the chosen time, says so, blocks the request and goes back keeping the cart', async () => {
    fits = (ids) => ids.length < 2;
    mockParams = { artistId: 'a1', items: 's1~1~', startAt: START };
    await wrap(<ReviewAndPay />);
    await screen.findByLabelText('Your booking');
    await fireEvent.press(screen.getByRole('button', { name: 'Add another service' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Add Arabic Mehendi' }));

    expect(await screen.findByText(/no longer fits all your services/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Request booking' })).toBeDisabled();
    await fireEvent.press(screen.getByRole('button', { name: 'Change time' }));
    expect(mockDismissTo).toHaveBeenCalledWith({ pathname: '/customer/book/[artistId]', params: { artistId: 'a1', items: 's1~1~;s2~1~' } });

    // Taking the second service off again makes the time fit.
    await fireEvent.press(screen.getByRole('button', { name: 'Remove Arabic Mehendi from the booking' }));
    await waitFor(() => expect(screen.queryByText(/no longer fits/)).toBeNull());
    expect(screen.getByRole('button', { name: 'Request booking' })).toBeEnabled();
  });

  it('a failed re-check of the time offers a retry and still lets the request go (the server checks too)', async () => {
    let fail = true;
    const base = send.getMockImplementation();
    send.mockImplementation(async (req: TransportRequest) => {
      if (fail && req.path.startsWith('/artists/a1/availability')) return { status: 500, json: { detail: 'Server error' } };
      return base ? base(req) : { status: 200, json: {} };
    });
    mockParams = { artistId: 'a1', items: 's1~1~', startAt: START };
    await wrap(<ReviewAndPay />);
    expect(await screen.findByText(/Couldn’t check the time still works/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Request booking' })).toBeEnabled();
    fail = false;
    await fireEvent.press(screen.getByRole('button', { name: 'Retry' }));
    await waitFor(() => expect(screen.queryByText(/Couldn’t check the time/)).toBeNull());
  });

  it('a slot taken meanwhile goes back to Date & time with the whole cart', async () => {
    const base = send.getMockImplementation();
    send.mockImplementation(async (req: TransportRequest) => {
      if (req.method === 'POST' && req.path === '/bookings') return { status: 409, json: { code: 'conflict', message: 'That time was just taken.' } };
      return base ? base(req) : { status: 200, json: {} };
    });
    mockParams = { artistId: 'a1', items: 's1~1~;s2~1~', startAt: START };
    await wrap(<ReviewAndPay />);
    await screen.findByLabelText('Your booking');
    await fillAddress();
    await fireEvent.press(screen.getByRole('button', { name: 'Request booking' }));
    await waitFor(() => expect(mockDismissTo).toHaveBeenCalledWith({ pathname: '/customer/book/[artistId]', params: { artistId: 'a1', items: 's1~1~;s2~1~' } }));
  });

  it('shows the server’s refusal and stays put', async () => {
    const base = send.getMockImplementation();
    send.mockImplementation(async (req: TransportRequest) => {
      if (req.method === 'POST' && req.path === '/bookings') return { status: 422, json: { code: 'validation_error', message: 'A booking can hold at most 8 services.' } };
      return base ? base(req) : { status: 200, json: {} };
    });
    mockParams = { artistId: 'a1', items: 's1~1~;s2~1~', startAt: START };
    await wrap(<ReviewAndPay />);
    await screen.findByLabelText('Your booking');
    await fillAddress();
    await fireEvent.press(screen.getByRole('button', { name: 'Request booking' }));
    expect(await screen.findByText(/at most 8 services/)).toBeTruthy();
    expect(mockReplace).not.toHaveBeenCalled();
  });
});
