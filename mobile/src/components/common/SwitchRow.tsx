import { Switch, View } from 'react-native';
import { AppText } from './AppText';
import { useTheme } from '../../core/theme/theme-provider';

interface SwitchRowProps {
  /** What the switch turns on; also its accessible name. */
  label: string;
  /** Smaller supporting copy under the label. */
  hint?: string;
  value: boolean;
  onChange: (value: boolean) => void;
  disabled?: boolean;
}

/** A setting that is on or off: its label (and a hint) beside a switch in the brand colour. */
export function SwitchRow({ label, hint, value, onChange, disabled = false }: SwitchRowProps) {
  const theme = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing[3] }}>
      <View style={{ flex: 1, gap: theme.spacing[0.5] }}>
        <AppText variant="label" style={{ color: theme.colors.textPrimary }}>{label}</AppText>
        {hint ? <AppText variant="caption" style={{ color: theme.colors.textMuted }}>{hint}</AppText> : null}
      </View>
      <Switch
        accessibilityLabel={label}
        value={value}
        disabled={disabled}
        onValueChange={onChange}
        trackColor={{ true: theme.colors.brand, false: theme.colors.separator }}
      />
    </View>
  );
}
