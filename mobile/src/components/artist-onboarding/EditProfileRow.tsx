import { Alert } from 'react-native';
import { MenuRow } from '../common/MenuRow';
import { useArtistFlow } from '../../context/artist-onboarding/flow-context';

/**
 * Me → Edit profile for an approved artist. Saving the edits sends the profile back to review, so it asks first; the
 * artist layout then opens the onboarding steps at Profile. The profile stays live (and Cancel there brings the artist
 * back here) until Continue on Profile reopens it as a draft.
 */
export function EditProfileRow() {
  const { startEditing } = useArtistFlow();

  const confirm = () =>
    Alert.alert(
      'Edit your profile?',
      'Once you save changes, clients can’t see or book you until we review them again. You can cancel before saving. Your existing bookings stay as they are.',
      [
        { text: 'Not now', style: 'cancel' },
        { text: 'Edit profile', onPress: startEditing },
      ],
    );

  return <MenuRow label="Edit profile" onPress={confirm} />;
}
