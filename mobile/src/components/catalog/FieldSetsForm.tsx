import { View } from 'react-native';
import { AppText } from '../common/AppText';
import { DetailFieldsForm } from './DetailFieldsForm';
import { useTheme } from '../../core/theme/theme-provider';
import type { FieldDef } from '../../types/catalog/catalog';
import type { FieldValues } from '../../utils/catalog/fields';

interface FieldSetsFormProps {
  title: string;
  /** One form per set (a booked service), headed by its name. Sets without fields are skipped. */
  sets: { key: string; name: string; fields: FieldDef[] }[];
  values: Record<string, FieldValues>;
  errors: Record<string, string | null>;
  onChange: (key: string, values: FieldValues) => void;
}

/** Several services' booking questions under one heading, each set titled with its service. Nothing without any. */
export function FieldSetsForm({ title, sets, values, errors, onChange }: FieldSetsFormProps) {
  const theme = useTheme();
  const asked = sets.filter((s) => s.fields.length);
  if (!asked.length) return null;
  return (
    <View style={{ gap: theme.spacing[3] }}>
      <AppText variant="subtitle" accessibilityRole="header" style={{ color: theme.colors.textPrimary }}>{title}</AppText>
      {asked.map((set) => (
        <View key={set.key} style={{ gap: theme.spacing[2] }}>
          <AppText variant="label" style={{ color: theme.colors.textSecondary }}>{set.name}</AppText>
          <DetailFieldsForm fields={set.fields} values={values[set.key] ?? {}} onChange={(v) => onChange(set.key, v)} />
          {errors[set.key] ? <AppText variant="caption" accessibilityRole="alert" style={{ color: theme.colors.error }}>{errors[set.key]}</AppText> : null}
        </View>
      ))}
    </View>
  );
}
