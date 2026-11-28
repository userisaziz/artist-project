import { View } from 'react-native';
import { AppButton } from './AppButton';
import { AppText } from './AppText';
import { useTheme } from '../../core/theme/theme-provider';
import { errorMessage } from '../../core/api/error-message';

interface InlineRetryProps {
  /** What failed, e.g. "Couldn’t refresh your earnings." The server's message follows it. */
  message: string;
  error: unknown;
  onRetry: () => void;
  /** Screen-reader label for Retry when a screen has more than one. */
  retryLabel?: string;
}

/** A failed load or refresh that leaves the rest of the screen in place: one line and Retry, instead of ErrorView's full block. */
export function InlineRetry({ message, error, onRetry, retryLabel }: InlineRetryProps) {
  const theme = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing[2], paddingVertical: theme.spacing[2] }}>
      <AppText variant="caption" accessibilityRole="alert" style={{ flex: 1, color: theme.colors.error }}>{`${message} ${errorMessage(error)}`}</AppText>
      <AppButton label="Retry" accessibilityLabel={retryLabel} variant="secondary" onPress={onRetry} />
    </View>
  );
}
