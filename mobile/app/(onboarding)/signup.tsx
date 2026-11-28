import { useState } from 'react';
import { Switch, View } from 'react-native';
import { FormScreen, FormHeading } from '../../src/components/common/FormScreen';
import { AppText } from '../../src/components/common/AppText';
import { AppButton } from '../../src/components/common/AppButton';
import { AppTextField } from '../../src/components/common/AppTextField';
import { useTheme } from '../../src/core/theme/theme-provider';
import { useAuth } from '../../src/context/auth/auth-provider';
import { errorMessage } from '../../src/core/api/error-message';
import { BAD_EMAIL, isValidOptionalEmail } from '../../src/utils/auth/email';
import { signupErrorField } from '../../src/utils/auth/signup-error';
import { confirmSignOut } from '../../src/utils/auth/confirm-sign-out';
import { formatDateOfBirth, readDateOfBirth } from '../../src/utils/auth/date-of-birth';

// Atelier hi-fi "Your details" (v4): first/last name side by side, date of birth, optional email, the WhatsApp opt-in
// (off until chosen), Continue pinned.
export default function SignupScreen() {
  const theme = useTheme();
  const { completeSignup, signOut } = useAuth();
  const [first, setFirst] = useState('');
  const [nameError, setNameError] = useState<string | null>(null);
  const [last, setLast] = useState('');
  const [dob, setDob] = useState('');
  const [dobError, setDobError] = useState<string | null>(null);
  const [email, setEmail] = useState('');
  const [emailError, setEmailError] = useState<string | null>(null);
  // An explicit opt-in: off until the person turns it on (Edit account changes it later).
  const [whatsapp, setWhatsapp] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // The same rule the server applies (app/user/service.py): a real date, and 18 years of it.
  const dateOfBirth = readDateOfBirth(dob);

  const submit = async () => {
    if (dateOfBirth.iso === null) { setDobError(dateOfBirth.error); return; }
    const trimmedEmail = email.trim();
    if (!isValidOptionalEmail(trimmedEmail)) { setEmailError(BAD_EMAIL); return; }
    setSaving(true);
    setError(null);
    try {
      await completeSignup({ first_name: first.trim(), last_name: last.trim() || null, date_of_birth: dateOfBirth.iso, email: trimmedEmail || null, whatsapp_booking_updates: whatsapp });
      // success → the gate moves on to Choose role
    } catch (e) {
      // The server's message goes under the input it is about; only an unplaced one is a general error.
      const field = signupErrorField(e);
      if (field === 'email') setEmailError(errorMessage(e, { conflict: 'That email is already used by another account.', validation_error: BAD_EMAIL }));
      else if (field === 'dateOfBirth') setDobError(errorMessage(e));
      else if (field === 'name') setNameError(errorMessage(e));
      else setError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  // The number is already verified, so there is no OTP to go back to: the chevron signs out ("not you?") after asking,
  // and the one way forward is Continue.
  return (
    <FormScreen
      onBack={() => confirmSignOut(signOut)}
      step={3}
      footer={(
        <View>
          <AppButton label="Continue" onPress={() => { void submit(); }} loading={saving} disabled={!first.trim()} />
        </View>
      )}
    >
      <FormHeading eyebrow="YOUR DETAILS" title="What’s your" accent="name?" />
      <View style={{ flexDirection: 'row', gap: 10, marginTop: 18 }}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <AppTextField label="First name" hideLabel placeholder="First name" value={first} onChangeText={(t) => { setFirst(t); setNameError(null); }} error={nameError} autoCapitalize="words" autoComplete="given-name" textContentType="givenName" autoFocus />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <AppTextField label="Last name" hideLabel placeholder="Last name" value={last} onChangeText={setLast} autoCapitalize="words" autoComplete="family-name" textContentType="familyName" />
        </View>
      </View>
      <View style={{ marginTop: 10 }}>
        <AppTextField
          label="Date of birth"
          hideLabel
          placeholder="Date of birth (DD/MM/YYYY)"
          value={dob}
          onChangeText={(t) => { setDob(formatDateOfBirth(t)); setDobError(null); }}
          onBlur={() => setDobError(readDateOfBirth(dob).error)}
          error={dobError}
          keyboardType="number-pad"
          maxLength={10}
          // The HTML standard spells this "bday"; RN 0.86 hands Android the value as-is unless it is a known
          // web name, and "birthdate-full" is exactly what "bday" would have become.
          autoComplete="birthdate-full"
        />
      </View>
      <View style={{ marginTop: 10 }}>
        <AppTextField
          label="Email (optional)"
          hideLabel
          placeholder="Email"
          value={email}
          onChangeText={(t) => { setEmail(t); setEmailError(null); }}
          error={emailError}
          keyboardType="email-address"
          autoCapitalize="none"
          autoComplete="email"
          textContentType="emailAddress"
          accessory={(
            <View style={{ paddingHorizontal: theme.spacing.sm, paddingVertical: 2, borderRadius: theme.radii.pill, backgroundColor: theme.colors.fieldHalo }}>
              <AppText variant="eyebrow" style={{ fontSize: 11, letterSpacing: 0, color: theme.colors.brand }}>Optional</AppText>
            </View>
          )}
        />
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 18 }}>
        <View style={{ flex: 1 }}>
          <AppText variant="label" style={{ color: theme.colors.textPrimary }}>Booking updates on WhatsApp</AppText>
          <AppText variant="caption" style={{ color: theme.colors.textMuted }}>Confirmations and reminders for your bookings. You can change this later.</AppText>
        </View>
        <Switch accessibilityLabel="Booking updates on WhatsApp" value={whatsapp} onValueChange={setWhatsapp} trackColor={{ true: theme.colors.brand, false: theme.colors.separator }} />
      </View>
      {error ? <AppText variant="caption" style={{ color: theme.colors.error, marginTop: theme.spacing.md }}>{error}</AppText> : null}
    </FormScreen>
  );
}
