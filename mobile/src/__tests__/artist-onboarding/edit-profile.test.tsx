import type { ReactElement } from 'react';
import { Alert } from 'react-native';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ThemeProvider } from '../../core/theme/theme-provider';
import { transport } from '../../core/api/client';
import { ArtistFlowContext } from '../../context/artist-onboarding/flow-context';
import { EditProfileRow } from '../../components/artist-onboarding/EditProfileRow';
import { artistProfileFixture } from '../../mocks/artist-onboarding/artist-onboarding';
import { userFixture } from '../../mocks/auth/auth';
import type { ArtistProfile } from '../../types/artist-onboarding/artist-onboarding';
import ProfileStep from '../../../app/artist/onboarding/profile';

jest.mock('../../context/auth/auth-provider', () => ({
  useAuth: () => ({ user: jest.requireActual('../../mocks/auth/auth').userFixture }),
}));
const mockPush = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush, dismissTo: jest.fn() }) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('expo-image', () => ({ Image: require('react-native').View }));
jest.mock('../../hooks/catalog/catalog', () => ({
  useCategories: () => ({ data: [{ id: 12, name: 'Bridal' }], isPending: false, isError: false }),
  useCities: () => ({ data: ['Bengaluru'], isPending: false, isError: false }),
}));

type AlertButton = { text?: string; onPress?: () => void };
const send = jest.spyOn(transport, 'request');
const alert = jest.spyOn(Alert, 'alert');
const profileKey = ['artist', 'me', userFixture.id];
let client: QueryClient;
const startEditing = jest.fn();
const cancelEditing = jest.fn();
const wrap = (ui: ReactElement, editing = false) => render(
  <QueryClientProvider client={client}>
    <ThemeProvider>
      <ArtistFlowContext.Provider value={{ editing, startEditing, cancelEditing, returnTo: null }}>{ui}</ArtistFlowContext.Provider>
    </ThemeProvider>
  </QueryClientProvider>,
);
/** Presses the dialog button labelled `text` in the most recent Alert. */
const choose = (text: string) => {
  const buttons = alert.mock.calls.at(-1)?.[2] as AlertButton[];
  buttons.find((b) => b.text === text)?.onPress?.();
};
const editStep = (profile: ArtistProfile) => {
  client.setQueryData(profileKey, profile);
  return wrap(<ProfileStep />, true);
};

beforeEach(() => {
  client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity }, mutations: { retry: false } } });
  send.mockReset();
  alert.mockReset();
  startEditing.mockReset();
  cancelEditing.mockReset();
  mockPush.mockReset();
});
afterEach(() => { client.clear(); });
afterAll(() => { send.mockRestore(); alert.mockRestore(); });

it('asks first, then opens Profile without taking the live profile down yet', async () => {
  await wrap(<EditProfileRow />);

  await fireEvent.press(screen.getByRole('button'));
  expect(alert.mock.calls[0][0]).toBe('Edit your profile?');
  choose('Edit profile');

  expect(startEditing).toHaveBeenCalled();
  expect(send).not.toHaveBeenCalled(); // the reopen waits for the first save
});

it('does nothing when the artist backs out', async () => {
  await wrap(<EditProfileRow />);
  await fireEvent.press(screen.getByRole('button'));
  choose('Not now');
  expect(send).not.toHaveBeenCalled();
  expect(startEditing).not.toHaveBeenCalled();
});

it('Cancel on Profile leaves an approved profile live and untouched', async () => {
  await editStep(artistProfileFixture({ status: 'approved' }));
  expect(screen.getByText('Your profile stays live until you continue.')).toBeTruthy();

  await fireEvent.press(screen.getByRole('button', { name: 'Cancel' }));

  expect(cancelEditing).toHaveBeenCalled();
  expect(send).not.toHaveBeenCalled();
});

it('a rejected profile can cancel back to In review too', async () => {
  await editStep(artistProfileFixture({ status: 'rejected' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
  expect(cancelEditing).toHaveBeenCalled();
});

it('Continue reopens an approved profile, then saves it', async () => {
  send.mockImplementation(async () => ({ status: 200, json: artistProfileFixture({ status: 'draft' }) }));
  await editStep(artistProfileFixture({ status: 'approved' }));

  await fireEvent.press(screen.getByRole('button', { name: 'Continue' }));

  await waitFor(() => expect(mockPush).toHaveBeenCalledWith('/artist/onboarding/location'));
  expect(send.mock.calls.map(([r]) => `${r.method} ${r.path}`)).toEqual(['POST /artists/me/reopen', 'PUT /artists/me/profile']);
});

it('says why the profile could not be reopened, and saves nothing', async () => {
  send.mockResolvedValue({ status: 409, json: { code: 'conflict', message: 'Profile is pending; only an approved profile can be reopened' } });
  await editStep(artistProfileFixture({ status: 'approved' }));

  await fireEvent.press(screen.getByRole('button', { name: 'Continue' }));

  expect(await screen.findByText('Profile is pending; only an approved profile can be reopened')).toBeTruthy();
  expect(send).toHaveBeenCalledTimes(1);
  expect(mockPush).not.toHaveBeenCalled();
});
