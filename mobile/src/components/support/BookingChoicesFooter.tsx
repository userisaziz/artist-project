import { View } from 'react-native';
import { AppButton } from '../common/AppButton';
import { AppText } from '../common/AppText';
import { ErrorView } from '../common/StateViews';
import { useTheme } from '../../core/theme/theme-provider';

interface BookingChoicesFooterProps {
  loading: boolean;
  /** The bookings couldn't load (null when they did). */
  error: unknown;
  onRetry: () => void;
  /** Absent when every booking is already a choice. */
  onShowMore?: () => void;
  loadingMore?: boolean;
}

/** Under "What's it about?": the bookings' loading or error state, or "Show more bookings". */
export function BookingChoicesFooter({ loading, error, onRetry, onShowMore, loadingMore = false }: BookingChoicesFooterProps) {
  const theme = useTheme();
  if (loading) return <AppText variant="caption" accessibilityLiveRegion="polite" style={{ color: theme.colors.textMuted }}>Loading your bookings…</AppText>;
  if (error) {
    return (
      <View style={{ gap: theme.spacing.xs }}>
        <AppText variant="caption" style={{ color: theme.colors.textMuted }}>Your bookings couldn’t load, so they aren’t listed here.</AppText>
        <ErrorView error={error} onRetry={onRetry} />
      </View>
    );
  }
  return onShowMore ? <AppButton label="Show more bookings" variant="outline" loading={loadingMore} onPress={onShowMore} /> : null;
}
