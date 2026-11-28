import { Alert } from 'react-native';

/**
 * Asks before a Back or close button that has nothing behind it but signing out (Your details, Choose role, the artist
 * Intro). A chevron reads as "previous screen", so leaving the account from it must never be a surprise.
 */
export function confirmSignOut(signOut: () => Promise<void>): void {
  Alert.alert(
    'Sign out?',
    'You’ll be signed out. Log in again with your number to pick up where you left off.',
    [
      { text: 'Stay', style: 'cancel' },
      { text: 'Sign out', style: 'destructive', onPress: () => { void signOut(); } },
    ],
  );
}
