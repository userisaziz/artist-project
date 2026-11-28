import { ApiError } from '../../core/api/types';
import { errorMessage } from '../../core/api/error-message';

// Mirrors backend app/auth/config.py (otp_ttl_minutes, otp_max_attempts); change them together.
export const OTP_TTL_MS = 5 * 60_000;
export const OTP_MAX_ATTEMPTS = 5;

export type OtpFailure = 'incorrect' | 'expired' | 'locked' | 'rate_limited' | 'other';

/**
 * Why a code was refused. The server answers every refusal with the same `auth_error` ("Invalid or expired code", so a
 * guesser learns nothing), so the screen tells the cases apart from what it knows itself: how long ago this code was
 * sent and how many wrong tries it has had, counting the one that just failed.
 */
export function otpFailure(e: unknown, { sentAt, wrongTries, now }: { sentAt: number; wrongTries: number; now: number }): OtpFailure {
  if (!(e instanceof ApiError)) return 'other';
  if (e.code === 'rate_limited') return 'rate_limited';
  if (e.code !== 'auth_error') return 'other';
  if (now - sentAt >= OTP_TTL_MS) return 'expired';
  if (wrongTries >= OTP_MAX_ATTEMPTS) return 'locked';
  return 'incorrect';
}

export function otpFailureMessage(failure: OtpFailure, e: unknown, wrongTries: number): string {
  switch (failure) {
    case 'expired':
      return 'That code has expired. Tap Resend code for a new one.';
    case 'locked':
      return 'Too many wrong tries for this code. Tap Resend code for a new one.';
    case 'rate_limited':
      return 'Too many attempts. Please wait a few minutes and try again.';
    case 'incorrect': {
      const left = OTP_MAX_ATTEMPTS - wrongTries;
      return `That code is incorrect. ${left} ${left === 1 ? 'try' : 'tries'} left.`;
    }
    default:
      return errorMessage(e);
  }
}
