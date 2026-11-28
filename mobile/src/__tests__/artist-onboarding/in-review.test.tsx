import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ThemeProvider } from '../../core/theme/theme-provider';
import { ApiError } from '../../core/api/types';
import { artistProfileFixture } from '../../mocks/artist-onboarding/artist-onboarding';
import { userFixture } from '../../mocks/auth/auth';
import type { ArtistProfile } from '../../types/artist-onboarding/artist-onboarding';
import InReviewScreen from '../../../app/artist/in-review';

const mockPush = jest.fn();
const mockChooseRole = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock('../../context/auth/auth-provider', () => ({
  useAuth: () => ({ user: jest.requireActual('../../mocks/auth/auth').userFixture, chooseRole: mockChooseRole, signOut: jest.fn() }),
}));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

let client: QueryClient;
const wrap = (profile: ArtistProfile) => {
  client.setQueryData(['artist', 'me', userFixture.id], profile);
  return render(<QueryClientProvider client={client}><ThemeProvider><InReviewScreen /></ThemeProvider></QueryClientProvider>);
};

beforeEach(() => {
  client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
  mockPush.mockReset();
  mockChooseRole.mockReset();
});
afterEach(() => client.clear());

it('moves a waiting artist into the customer app', async () => {
  mockChooseRole.mockResolvedValue(undefined);
  await wrap(artistProfileFixture({ status: 'pending' }));

  await fireEvent.press(screen.getByRole('button', { name: 'Browse as customer' }));

  await waitFor(() => expect(mockChooseRole).toHaveBeenCalledWith('customer'));
  expect(screen.queryByRole('button', { name: 'Contact support' })).toBeNull(); // only a paused profile needs it
});

it('says why Browse as customer failed instead of silently stopping', async () => {
  mockChooseRole.mockRejectedValue(new ApiError('network_error', 'Network unreachable. Check your connection.', 0));
  await wrap(artistProfileFixture({ status: 'pending' }));

  await fireEvent.press(screen.getByRole('button', { name: 'Browse as customer' }));

  expect(await screen.findByText('Network unreachable. Check your connection.')).toBeTruthy();
});

it('a paused artist can reach support', async () => {
  await wrap(artistProfileFixture({ status: 'suspended' }));

  await fireEvent.press(screen.getByRole('button', { name: 'Contact support' }));

  expect(mockPush).toHaveBeenCalledWith('/artist/support');
});
