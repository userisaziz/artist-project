import { Alert, type AlertButton } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ThemeProvider } from '../../core/theme/theme-provider';
import { ApiError } from '../../core/api/types';
import CustomerProfile from '../../../app/customer/(tabs)/profile';

const mockChooseRole = jest.fn();
const mockSignOut = jest.fn();
jest.mock('../../context/auth/auth-provider', () => ({
  useAuth: () => ({ user: jest.requireActual('../../mocks/auth/auth').userFixture, chooseRole: mockChooseRole, signOut: mockSignOut }),
}));
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn(), navigate: jest.fn() }) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('expo-constants', () => ({ __esModule: true, default: { expoConfig: { version: '1.2.3' } } }));

const alert = jest.spyOn(Alert, 'alert');
/** Taps the alert button labelled `text` from the last Alert.alert call. */
const tapAlert = (text: string) => act(() => {
  const buttons = (alert.mock.calls.at(-1)?.[2] ?? []) as AlertButton[];
  buttons.find((b) => b.text === text)?.onPress?.();
});

const wrap = () => render(<QueryClientProvider client={new QueryClient()}><ThemeProvider><CustomerProfile /></ThemeProvider></QueryClientProvider>);

beforeEach(() => {
  alert.mockReset();
  mockChooseRole.mockReset();
  mockSignOut.mockReset();
});

it('asks before becoming an artist and before logging out, and shows the app version', async () => {
  mockChooseRole.mockResolvedValue(undefined);
  await wrap();

  expect(screen.getByText('Version 1.2.3')).toBeTruthy();
  await fireEvent.press(screen.getByText('Become an artist'));
  expect(alert).toHaveBeenCalledWith('Become an artist?', expect.any(String), expect.any(Array));
  expect(mockChooseRole).not.toHaveBeenCalled();
  await tapAlert('Continue');
  expect(mockChooseRole).toHaveBeenCalledWith('artist');

  await fireEvent.press(screen.getByText('Log out'));
  expect(mockSignOut).not.toHaveBeenCalled();
  await tapAlert('Stay signed in');
  expect(mockSignOut).not.toHaveBeenCalled();
  await tapAlert('Log out');
  expect(mockSignOut).toHaveBeenCalled();
});

it('says why when switching to the artist side fails', async () => {
  mockChooseRole.mockRejectedValue(new ApiError('server_error', 'Something went wrong', 500));
  await wrap();

  await fireEvent.press(screen.getByText('Become an artist'));
  await tapAlert('Continue');
  expect(await screen.findByText('Something went wrong')).toBeTruthy();
});
