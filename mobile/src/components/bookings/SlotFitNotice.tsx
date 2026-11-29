import { View } from 'react-native';
import { AppText } from '../common/AppText';
import { AppButton } from '../common/AppButton';
import { InlineRetry } from '../common/InlineRetry';
import { useTheme } from '../../core/theme/theme-provider';

interface SlotFitNoticeProps {
  /** Whether the chosen start still fits every service in the booking. */
  fit: 'checking' | 'fits' | 'taken' | 'error';
  /** Why the re-check failed, when it did. */
  error: unknown;
  onChangeTime: () => void;
  onRetry: () => void;
}

/** Review: the chosen time no longer fits (the booking got longer, or someone took it), with "Change time"; or the
 *  re-check failed, with a retry. Nothing while it fits or is being checked. */
export function SlotFitNotice({ fit, error, onChangeTime, onRetry }: SlotFitNoticeProps) {
  const theme = useTheme();
  if (fit === 'error') return <InlineRetry message="Couldn’t check the time still works." error={error} onRetry={onRetry} />;
  if (fit !== 'taken') return null;
  return (
    <View accessibilityLiveRegion="polite" style={{ gap: theme.spacing[2.5], borderRadius: theme.radii.md, backgroundColor: theme.colors.pendingSoft, padding: theme.spacing[3] }}>
      <AppText variant="label" accessibilityRole="alert" style={{ color: theme.colors.pendingInk }}>
        This time no longer fits all your services. Pick another time to keep them together.
      </AppText>
      <AppButton label="Change time" variant="secondary" onPress={onChangeTime} />
    </View>
  );
}
