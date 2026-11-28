import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { PressableFeedback } from '../../src/components/common/PressableFeedback';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { AppText } from '../../src/components/common/AppText';
import { AppButton } from '../../src/components/common/AppButton';
import { FormScreen, FormHeading } from '../../src/components/common/FormScreen';
import { OtpInput } from '../../src/components/common/OtpInput';
import { formatPhone } from '../../src/components/common/PhoneInput';
import { useTheme } from '../../src/core/theme/theme-provider';
import { useAuth } from '../../src/context/auth/auth-provider';
import { ApiError } from '../../src/core/api/types';
import { errorMessage } from '../../src/core/api/error-message';
import { otpFailure, otpFailureMessage } from '../../src/utils/auth/otp-error';

const RESEND_SECONDS = 60;

export default function OtpScreen() {
  const { phone = '' } = useLocalSearchParams<{ phone: string }>();
  const theme = useTheme();
  const router = useRouter();
  const { verifyOtp, requestOtp } = useAuth();
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [shaking, setShaking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [resending, setResending] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(RESEND_SECONDS);
  // What this screen knows about the current code, to tell expired / locked / incorrect apart (see otpFailure).
  const sentAt = useRef(0);
  const wrongTries = useRef(0);
  useEffect(() => { sentAt.current = Date.now(); }, []); // the code was sent just before this screen opened

  useEffect(() => {
    if (secondsLeft <= 0) return;
    const t = setTimeout(() => setSecondsLeft((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [secondsLeft]);

  const submit = async (value: string) => {
    setBusy(true);
    setError(null);
    setShaking(false);
    try {
      await verifyOtp(phone, value); // success → gate flips to (app); nothing to navigate here
    } catch (e) {
      if (e instanceof ApiError && e.code === 'auth_error') {
        wrongTries.current += 1;
        const failure = otpFailure(e, { sentAt: sentAt.current, wrongTries: wrongTries.current, now: Date.now() });
        setError(otpFailureMessage(failure, e, wrongTries.current));
        setShaking(true); // clears + shakes OtpInput; reset below so a repeat failure re-triggers it
        setTimeout(() => setShaking(false), 350);
      } else if (e instanceof ApiError && e.code === 'rate_limited') {
        setError(otpFailureMessage('rate_limited', e, wrongTries.current));
      } else {
        setError(errorMessage(e)); // network/server trouble: keep the digits so Verify can retry as-is
      }
    } finally {
      setBusy(false);
    }
  };

  const resend = async () => {
    setResending(true);
    try {
      await requestOtp(phone);
      sentAt.current = Date.now(); // a new code: fresh lifetime and attempts
      wrongTries.current = 0;
      setSecondsLeft(RESEND_SECONDS);
      setError(null);
    } catch (e) {
      setError(errorMessage(e, { rate_limited: 'Please wait before requesting another code' }));
    } finally {
      setResending(false);
    }
  };

  const canResend = secondsLeft <= 0 && !resending;

  // Atelier hi-fi "Verify" (v4): step 2 of 3, six code boxes, resend timer, Verify pinned above the keyboard.
  return (
    <FormScreen
      onBack={() => router.back()}
      step={2}
      footer={<AppButton label="Verify" onPress={() => { void submit(code); }} loading={busy} disabled={code.length !== 6} />}
    >
      <FormHeading
        eyebrow="VERIFY"
        title="Enter the"
        accent="code."
        subtitle={(
          <>
            Sent to {formatPhone(phone)} ·{' '}
            <AppText variant="label" accessibilityRole="link" onPress={() => router.back()} style={{ fontSize: 13, color: theme.colors.brand }}>Edit</AppText>
          </>
        )}
      />
      <View style={{ marginTop: 18 }}>
        <OtpInput onComplete={submit} onChange={(c) => { setCode(c); if (c) setError(null); }} error={shaking} busy={busy} />
      </View>
      {error ? <AppText variant="caption" style={{ color: theme.colors.error, marginTop: theme.spacing.sm }}>{error}</AppText> : null}
      <PressableFeedback
        accessibilityRole="button"
        accessibilityState={{ disabled: !canResend }}
        onPress={canResend ? resend : undefined}
        hitSlop={theme.spacing.sm}
        style={{ alignSelf: 'flex-start', marginTop: 12 }}
      >
        {resending ? (
          <AppText variant="caption" style={{ color: theme.colors.textMuted }}>Sending…</AppText>
        ) : secondsLeft > 0 ? (
          <AppText variant="caption" style={{ color: theme.colors.textMuted }}>
            Resend in <AppText variant="label" style={{ color: theme.colors.textPrimary }}>{`0:${String(secondsLeft).padStart(2, '0')}`}</AppText>
          </AppText>
        ) : (
          <AppText variant="label" style={{ color: theme.colors.brand }}>Resend code</AppText>
        )}
      </PressableFeedback>
    </FormScreen>
  );
}
