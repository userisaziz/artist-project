import { Alert } from 'react-native';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { ThemeProvider } from '../../core/theme/theme-provider';
import { ApiError } from '../../core/api/types';
import ChooseRoleScreen from '../../../app/(onboarding)/choose-role';

const mockChooseRole = jest.fn();
const mockSignOut = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ canGoBack: () => false, back: jest.fn() }) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('expo-image', () => ({ Image: require('react-native').View }));
jest.mock('../../context/auth/auth-provider', () => ({ useAuth: () => ({ chooseRole: mockChooseRole, signOut: mockSignOut }) }));

const wrap = () => render(<ThemeProvider><ChooseRoleScreen /></ThemeProvider>);
beforeEach(() => { mockChooseRole.mockReset(); mockSignOut.mockReset(); });

it('saves the picked role', async () => {
  mockChooseRole.mockResolvedValue(undefined);
  await wrap();
  await fireEvent.press(screen.getByRole('button', { name: 'Offer my services. Create your profile' }));
  await waitFor(() => expect(mockChooseRole).toHaveBeenCalledWith('artist'));
});

it('says why the role could not be saved', async () => {
  mockChooseRole.mockRejectedValue(new ApiError('server_error', 'The server is having a moment.', 500));
  await wrap();
  await fireEvent.press(screen.getByRole('button', { name: 'Book an artist. Browse artists' }));
  expect(await screen.findByText('The server is having a moment.')).toBeTruthy();
});

it('Back with no history asks before signing out', async () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  await wrap();
  await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
  expect(mockSignOut).not.toHaveBeenCalled();
  (alert.mock.calls[0][2] as { text?: string; onPress?: () => void }[]).find((b) => b.text === 'Sign out')?.onPress?.();
  expect(mockSignOut).toHaveBeenCalled();
  alert.mockRestore();
});
