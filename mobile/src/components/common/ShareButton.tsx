import { Share } from 'react-native';
import { PressableFeedback } from './PressableFeedback';
import { Icon } from './Icon';
import { useTheme } from '../../core/theme/theme-provider';
import { errorMessage } from '../../core/api/error-message';
import { toast } from '../../core/toast/toast';

interface ShareButtonProps {
  /** What is shared, for screen readers: "Share Ayesha Mehendi Art". */
  label: string;
  /** The text handed to the phone's share sheet. */
  message: string;
}

/** Opens the phone's share sheet (React Native's Share, no extra native module) with `message`. */
export function ShareButton({ label, message }: ShareButtonProps) {
  const theme = useTheme();
  const share = () => {
    Share.share({ message }).catch((e: unknown) => toast('error', 'Couldn’t open sharing', errorMessage(e)));
  };
  return (
    <PressableFeedback accessibilityRole="button" accessibilityLabel={label} onPress={share} hitSlop={8} style={{ padding: theme.spacing[1] }}>
      <Icon name="share" size={20} color={theme.colors.textMuted} />
    </PressableFeedback>
  );
}
