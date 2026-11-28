import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ThemeProvider } from '../../core/theme/theme-provider';
import { transport } from '../../core/api/client';
import type { TransportRequest } from '../../core/api/transport';
import { artistProfileFixture } from '../../mocks/artist-onboarding/artist-onboarding';
import { userFixture } from '../../mocks/auth/auth';
import IdentityStep from '../../../app/artist/onboarding/identity';

jest.mock('expo-router', () => ({ useRouter: () => ({ dismissTo: jest.fn() }) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('expo-image', () => ({ Image: require('react-native').View }));
jest.mock('../../context/auth/auth-provider', () => ({
  useAuth: () => ({ user: jest.requireActual('../../mocks/auth/auth').userFixture }),
}));
let mockKey = 0;
jest.mock('../../api/artist-onboarding/upload', () => ({
  pickImages: async () => [{ uri: 'file://card.jpg', width: 800, height: 500 }],
  uploadImage: async () => { mockKey += 1; return { key: `aadhaar/${mockKey}`, width: 800, height: 500 }; },
}));

const send = jest.spyOn(transport, 'request');
const draft = artistProfileFixture({ status: 'draft', kyc: null });
let client: QueryClient;
const wrap = () => render(<QueryClientProvider client={client}><ThemeProvider><IdentityStep /></ThemeProvider></QueryClientProvider>);
const VALID_AADHAAR = '234123412346'; // passes the Verhoeff check

beforeEach(() => {
  client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity }, mutations: { retry: false } } });
  client.setQueryData(['artist', 'me', userFixture.id], draft);
  send.mockReset();
});
afterEach(() => client.clear());
afterAll(() => send.mockRestore());

const fillCard = async () => {
  await fireEvent.changeText(screen.getByLabelText('Aadhaar number'), VALID_AADHAAR);
  await fireEvent.press(screen.getByRole('button', { name: 'Add front of card' }));
  await screen.findByRole('button', { name: 'Retake front of card' });
  await fireEvent.press(screen.getByRole('button', { name: 'Add back of card' }));
  await screen.findByRole('button', { name: 'Retake back of card' });
};

it('submits the Aadhaar only once the artist consents', async () => {
  send.mockImplementation(async (req: TransportRequest) => ({ status: 200, json: { ...draft, status: req.path.endsWith('/submit') ? 'pending' : 'draft', kyc: { aadhaar_last4: '2346' } } }));
  await wrap();
  await fillCard();

  await fireEvent.press(screen.getByRole('button', { name: 'Submit for review' }));
  expect(send).not.toHaveBeenCalled(); // no consent yet

  await fireEvent.press(screen.getByRole('checkbox', { name: 'I agree to share my Aadhaar for verification' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Submit for review' }));

  await waitFor(() => expect(send.mock.calls.map(([r]) => `${r.method} ${r.path}`)).toEqual(['PUT /artists/me/kyc', 'POST /artists/me/submit']));
});

it('shows the server error when saving the details fails', async () => {
  send.mockResolvedValue({ status: 422, json: { code: 'validation_error', message: 'Invalid Aadhaar number' } });
  await wrap();
  await fillCard();
  await fireEvent.press(screen.getByRole('checkbox', { name: 'I agree to share my Aadhaar for verification' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Submit for review' }));

  expect(await screen.findByText('Invalid Aadhaar number')).toBeTruthy();
});
