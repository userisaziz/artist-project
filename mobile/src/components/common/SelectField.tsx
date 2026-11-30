import { View } from 'react-native';
import { PressableFeedback } from './PressableFeedback';
import { AppText } from './AppText';
import { Icon } from './Icon';
import { fieldBorder } from './FieldHalo';
import { useTheme } from '../../core/theme/theme-provider';

interface SelectFieldProps {
  label: string;
  /** The current answer as shown in the box, or undefined for none yet. */
  value?: string;
  placeholder?: string;
  onPress: () => void;
  error?: string | null;
}

const HEIGHT = 50; // the same box as AppTextField

/** A choice question drawn like a text field: the label above, a box with the answer (or "Choose") and a chevron.
 *  Tapping it opens the choices in a sheet, so a form of several questions reads as a form, not a wall of chips. */
export function SelectField({ label, value, placeholder = 'Choose', onPress, error }: SelectFieldProps) {
  const theme = useTheme();
  return (
    <View>
      <AppText variant="label" style={{ color: theme.colors.textSecondary, marginBottom: theme.spacing.sm }}>{label}</AppText>
      <PressableFeedback
        accessibilityRole="button"
        accessibilityLabel={`${label}, ${value ?? 'not chosen'}`}
        accessibilityHint="Opens the choices"
        onPress={onPress}
        style={{
          height: HEIGHT,
          borderRadius: theme.radii.md,
          ...fieldBorder(theme.colors, false, !!error),
          backgroundColor: theme.colors.inputBackground,
          paddingHorizontal: theme.spacing[3],
          flexDirection: 'row',
          alignItems: 'center',
          gap: theme.spacing[2],
        }}
      >
        <AppText
          variant="body"
          numberOfLines={1}
          style={{ flex: 1, fontSize: theme.typography.subtitle.fontSize, color: value ? theme.colors.textPrimary : theme.colors.textMuted }}
        >
          {value ?? placeholder}
        </AppText>
        <Icon name="chevron-down" size={18} color={theme.colors.textSecondary} />
      </PressableFeedback>
      {error ? <AppText variant="caption" style={{ color: theme.colors.error, marginTop: theme.spacing.sm }}>{error}</AppText> : null}
    </View>
  );
}
