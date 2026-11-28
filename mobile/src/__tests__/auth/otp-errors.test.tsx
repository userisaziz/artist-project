import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { ThemeProvider } from '../../core/theme/theme-provider';
import { ApiError } from '../../core/api/types';
import { OTP_MAX_ATTEMPTS, OTP_TTL_MS, otpFailure } from '../../utils/auth/otp-error';
import OtpScreen from '../../../app/(auth)/otp';

const mockVerify = jest.fn();
jest.mock('expo-router', () => ({ useLocalSearchParams: () => ({ phone: '+919812345678' }), useRouter: () => ({ back: jest.fn() }) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('../../context/auth/auth-provider', () => ({ useAuth: () => ({ verifyOtp: mockVerify, requestOtp: jest.fn() }) }));

const refused = new ApiError('auth_error', 'Invalid or expired code', 401);

it('tells an expired code from a locked one from a wrong one (the server says the same for all three)', () => {
  const sentAt = 0;
  expect(otpFailure(refused, { sentAt, wrongTries: 1, now: 1_000 })).toBe('incorrect');
  expect(otpFailure(refused, { sentAt, wrongTries: OTP_MAX_ATTEMPTS, now: 1_000 })).toBe('locked');
  expect(otpFailure(refused, { sentAt, wrongTries: 1, now: OTP_TTL_MS })).toBe('expired');
  expect(otpFailure(new ApiError('rate_limited', 'Too many requests', 429), { sentAt, wrongTries: 0, now: 0 })).toBe('rate_limited');
  expect(otpFailure(new ApiError('network_error', 'Network unreachable.', 0), { sentAt, wrongTries: 0, now: 0 })).toBe('other');
});

// A refused code shakes and clears the boxes after 350 ms; wait that out so the next paste completes again.
const enter = async (code: string) => {
  await act(() => new Promise((resolve) => { setTimeout(resolve, 400); }));
  await fireEvent.changeText(screen.getByTestId('otp-box-0'), code);
};

it('counts down the tries on a wrong code, then says the code is locked', async () => {
  mockVerify.mockRejectedValue(refused);
  await render(<ThemeProvider><OtpScreen /></ThemeProvider>);

  await enter('111111');
  expect(await screen.findByText(`That code is incorrect. ${OTP_MAX_ATTEMPTS - 1} tries left.`)).toBeTruthy();
  for (let i = 1; i < OTP_MAX_ATTEMPTS; i += 1) await enter('111111');
  expect(await screen.findByText(/Too many wrong tries for this code/)).toBeTruthy();
});

it('keeps a network failure as its own message', async () => {
  mockVerify.mockRejectedValue(new ApiError('network_error', 'Network unreachable. Check your connection.', 0));
  await render(<ThemeProvider><OtpScreen /></ThemeProvider>);
  await enter('123456');
  expect(await screen.findByText('Network unreachable. Check your connection.')).toBeTruthy();
});
