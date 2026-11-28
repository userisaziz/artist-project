import type { ReactNode } from 'react';
import { View } from 'react-native';
import { PressableFeedback } from './PressableFeedback';
import { AppText } from './AppText';
import { Icon } from './Icon';
import { useTheme } from '../../core/theme/theme-provider';

interface CheckboxRowProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  /** The statement the person agrees to; also the checkbox's accessible name. */
  label: string;
  /** Smaller supporting copy under the label. */
  children?: ReactNode;
}

/** A tickable statement (consent, agreement): a square box beside its label, the whole row toggles. */
export function CheckboxRow({ checked, onChange, label, children }: CheckboxRowProps) {
  const theme = useTheme();
  const box = 22;
  return (
    <PressableFeedback
      accessibilityRole="checkbox"
      accessibilityLabel={label}
      accessibilityState={{ checked }}
      onPress={() => onChange(!checked)}
      style={{ flexDirection: 'row', gap: theme.spacing[3], alignItems: 'flex-start', paddingVertical: theme.spacing.sm }}
    >
      <View
        style={{
          width: box, height: box, borderRadius: theme.radii.xs, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center',
          borderColor: checked ? theme.colors.brand : theme.colors.border, backgroundColor: checked ? theme.colors.brand : theme.colors.surface,
        }}
      >
        {checked ? <Icon name="check" size={14} color={theme.colors.textOnBrand} /> : null}
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <AppText variant="label" style={{ color: theme.colors.textPrimary }}>{label}</AppText>
        {children}
      </View>
    </PressableFeedback>
  );
}
