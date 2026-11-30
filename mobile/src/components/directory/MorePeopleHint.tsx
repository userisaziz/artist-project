import { View } from 'react-native';
import { AppText } from '../common/AppText';
import { Icon } from '../common/Icon';
import { PressableFeedback } from '../common/PressableFeedback';
import { useTheme } from '../../core/theme/theme-provider';

interface MorePeopleHintProps {
  onMessage: () => void;
  /** The chat is being opened. */
  busy: boolean;
}

/** Under a package's price: a package is priced and timed for one booking, so a bigger group asks the artist first. */
export function MorePeopleHint({ onMessage, busy }: MorePeopleHintProps) {
  const theme = useTheme();
  return (
    <PressableFeedback
      accessibilityRole="button"
      accessibilityLabel="Booking for more people? Message the artist"
      accessibilityState={{ busy, disabled: busy }}
      disabled={busy}
      onPress={onMessage}
      style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing[2.5], borderRadius: theme.radii.md, borderWidth: 1, borderColor: theme.colors.separator, padding: theme.spacing[3] }}
    >
      <Icon name="chat" size={18} color={theme.colors.brand} />
      <View style={{ flex: 1 }}>
        <AppText variant="label" style={{ color: theme.colors.textPrimary }}>Booking for more people?</AppText>
        <AppText variant="caption" style={{ color: theme.colors.brand }}>{busy ? 'Opening the chat…' : 'Message the artist'}</AppText>
      </View>
      <Icon name="chevron-right" size={16} color={theme.colors.textMuted} />
    </PressableFeedback>
  );
}
