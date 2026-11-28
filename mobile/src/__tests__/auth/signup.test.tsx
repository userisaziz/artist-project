import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Alert } from 'react-native';
import { ThemeProvider } from '../../core/theme/theme-provider';
import SignupScreen from '../../../app/(onboarding)/signup';
import { ApiError } from '../../core/api/types';
import { BAD_EMAIL } from '../../utils/auth/email';

const mockSignup = jest.fn();
const mockSignOut = jest.fn();
jest.mock('../../context/auth/auth-provider', () => ({
  useAuth: () => ({ completeSignup: mockSignup, signOut: mockSignOut }),
}));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

type AlertButton = { text?: string; onPress?: () => void };
/** Presses the dialog button labelled `text` in the most recent Alert. */
const pressAlertButton = (alert: jest.SpyInstance, text: string) =>
  (alert.mock.calls.at(-1)?.[2] as AlertButton[]).find((b) => b.text === text)?.onPress?.();
const wrap = () => render(<ThemeProvider><SignupScreen /></ThemeProvider>);
const continueButton = () => screen.getByRole('button', { name: 'Continue' });

beforeEach(() => {
  mockSignup.mockReset();
  mockSignOut.mockReset();
});

it('sends the birthday in the format the API wants, once it is a real adult date', async () => {
  mockSignup.mockResolvedValue(undefined);
  await wrap();

  await fireEvent.changeText(screen.getByLabelText('First name'), 'Asha');
  await fireEvent.press(continueButton());
  expect(await screen.findByText('Enter your date of birth as DD/MM/YYYY.')).toBeTruthy();
  expect(mockSignup).not.toHaveBeenCalled();

  await fireEvent.changeText(screen.getByLabelText('Date of birth'), '12041995');
  expect(screen.getByDisplayValue('12/04/1995')).toBeTruthy(); // the mask groups as the user types
  await fireEvent.press(continueButton());

  await waitFor(() => expect(mockSignup).toHaveBeenCalledWith({
    first_name: 'Asha',
    last_name: null,
    date_of_birth: '1995-04-12',
    email: null,
    whatsapp_booking_updates: false, // an opt-in, off until chosen
  }));
});

it('refuses a minor before the network, in the server’s own words', async () => {
  mockSignup.mockResolvedValue(undefined);
  await wrap();

  await fireEvent.changeText(screen.getByLabelText('First name'), 'Asha');
  await fireEvent.changeText(screen.getByLabelText('Date of birth'), '01012012');
  await fireEvent.press(continueButton());

  expect(await screen.findByText('You must be at least 18 years old to continue.')).toBeTruthy();
  expect(mockSignup).not.toHaveBeenCalled();
});

it('the chevron leaves the account, because there is no OTP screen behind this one, but asks first', async () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  await wrap();

  await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
  expect(alert.mock.calls[0][1]).toMatch(/You’ll be signed out/);
  expect(mockSignOut).not.toHaveBeenCalled();

  pressAlertButton(alert, 'Stay');
  expect(mockSignOut).not.toHaveBeenCalled();
  pressAlertButton(alert, 'Sign out');
  expect(mockSignOut).toHaveBeenCalled();
  alert.mockRestore();
});

const fillValid = async () => {
  await fireEvent.changeText(screen.getByLabelText('First name'), 'Asha');
  await fireEvent.changeText(screen.getByLabelText('Date of birth'), '12041995');
};

it('WhatsApp updates are a visible choice, off until the person turns them on', async () => {
  mockSignup.mockResolvedValue(undefined);
  await wrap();
  const toggle = screen.getByLabelText('Booking updates on WhatsApp');
  expect(toggle.props.value).toBe(false);

  await fillValid();
  await fireEvent(toggle, 'valueChange', true);
  await fireEvent.press(continueButton());

  await waitFor(() => expect(mockSignup).toHaveBeenCalledWith(expect.objectContaining({ whatsapp_booking_updates: true })));
});

it('puts a server validation error under the field it is about', async () => {
  await wrap();
  await fillValid();

  // The server's age rule carries no field: its wording places it under the date of birth, not the email.
  mockSignup.mockRejectedValueOnce(new ApiError('validation_error', 'You must be at least 18 years old to continue', 422));
  await fireEvent.press(continueButton());
  expect(await screen.findByText('You must be at least 18 years old to continue')).toBeTruthy();
  expect(screen.queryByText(BAD_EMAIL)).toBeNull();

  mockSignup.mockRejectedValueOnce(new ApiError('validation_error', 'value is not a valid email address', 422, { field: 'email' }));
  await fireEvent.press(continueButton());
  expect(await screen.findByText(BAD_EMAIL)).toBeTruthy();
});

it('an error it cannot place shows as a general message', async () => {
  mockSignup.mockRejectedValue(new ApiError('server_error', 'The server is having a moment.', 500));
  await wrap();
  await fillValid();
  await fireEvent.press(continueButton());
  expect(await screen.findByText('The server is having a moment.')).toBeTruthy();
});
