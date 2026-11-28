import { Alert } from 'react-native';

/** Completing a booking can't be undone (it opens the review and closes the booking), so it asks first. */
export function confirmComplete(customer: string, onConfirm: () => void): void {
  Alert.alert('Mark this booking completed?', `Only once you’ve finished the service for ${customer}. This can’t be undone.`, [
    { text: 'Not yet', style: 'cancel' },
    { text: 'Mark completed', onPress: onConfirm },
  ]);
}
