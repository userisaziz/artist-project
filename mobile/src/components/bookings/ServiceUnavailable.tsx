import { View } from 'react-native';
import { AppButton } from '../common/AppButton';
import { AppText } from '../common/AppText';
import { useTheme } from '../../core/theme/theme-provider';

interface ServiceUnavailableProps {
  artistName: string;
  /** Back to the artist's page to pick another service. */
  onBack: () => void;
}

/** Booking step 1 when the chosen service is gone or can't be booked by slot: says why and offers a way out,
 *  instead of leaving a Continue that never enables. */
export function ServiceUnavailable({ artistName, onBack }: ServiceUnavailableProps) {
  const theme = useTheme();
  return (
    <View accessibilityLiveRegion="polite" style={{ marginTop: theme.spacing.md, gap: theme.spacing[3], borderRadius: theme.radii.card, borderWidth: 1, borderColor: theme.colors.separator, backgroundColor: theme.colors.surface, padding: theme.spacing.md }}>
      <AppText variant="subtitle" accessibilityRole="header" style={{ color: theme.colors.textPrimary }}>This service can’t be booked</AppText>
      <AppText variant="body" style={{ color: theme.colors.textSecondary }}>
        {`${artistName} no longer offers it, or it needs a quote first. Pick another service on their page.`}
      </AppText>
      <AppButton label={`Back to ${artistName}`} variant="secondary" onPress={onBack} />
    </View>
  );
}
