import { View } from 'react-native';
import { PressableFeedback } from './PressableFeedback';
import { usePathname, useRouter } from 'expo-router';
import { roleHome } from '../../utils/common/role-home';
import { AppText } from './AppText';
import { useTheme } from '../../core/theme/theme-provider';
import { Icon } from './Icon';

interface BackHeaderProps {
  title?: string;
  /** Small caption on the right, e.g. "Step 1 of 2". */
  step?: string;
  onBack?: () => void;
}

/** Round back button with an optional title, for screens pushed above the tabs. Opened cold (from a notification
 *  or a link) there is nothing behind the screen, so Back lands on the role's home instead of doing nothing. */
export function BackHeader({ title, step, onBack }: BackHeaderProps) {
  const theme = useTheme();
  const router = useRouter();
  const pathname = usePathname();
  const goBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace(roleHome(pathname));
  };
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing[3], minHeight: 44 }}>
      <PressableFeedback
        accessibilityRole="button"
        accessibilityLabel="Back"
        onPress={onBack ?? goBack}
        hitSlop={8}
        style={{ width: 40, height: 40, borderRadius: theme.radii.pill, backgroundColor: theme.colors.surface, borderWidth: 1, borderColor: theme.colors.separator, alignItems: 'center', justifyContent: 'center' }}
      >
        <Icon name="chevron-left" size={22} />
      </PressableFeedback>
      <AppText variant="title" style={{ flex: 1, color: theme.colors.heading }}>{title ?? ''}</AppText>
      {step ? <AppText variant="caption" style={{ color: theme.colors.textMuted }}>{step}</AppText> : null}
    </View>
  );
}
