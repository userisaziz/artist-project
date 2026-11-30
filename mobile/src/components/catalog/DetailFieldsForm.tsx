import { useState } from 'react';
import { View } from 'react-native';
import { AppText } from '../common/AppText';
import { AppTextField } from '../common/AppTextField';
import { ChoiceSheet, type Choice } from '../common/ChoiceSheet';
import { MultiChoiceSheet } from '../common/MultiChoiceSheet';
import { SelectField } from '../common/SelectField';
import { useTheme } from '../../core/theme/theme-provider';
import type { FieldDef, FieldValue } from '../../types/catalog/catalog';
import type { FieldValues } from '../../utils/catalog/fields';

interface DetailFieldsFormProps {
  /** The admin's fields for one scope (listing for the artist, booking for the customer). */
  fields: FieldDef[];
  values: FieldValues;
  onChange: (values: FieldValues) => void;
}

const NOT_SPECIFIED = 'Not specified';

/** The answer as the select box shows it: the picked option(s), Yes or No, or undefined for none yet. */
function shown(f: FieldDef, value: FieldValue | undefined): string | undefined {
  if (f.type === 'boolean') return value === true ? 'Yes' : value === false ? 'No' : undefined;
  if (f.type === 'multi_select') return Array.isArray(value) && value.length ? value.join(', ') : undefined;
  return typeof value === 'string' && value ? value : undefined;
}

/** Renders a category's admin-defined fields as inputs: text boxes, number and date entry, and choice questions as
 *  select fields that open their options in a sheet (one at a time). */
export function DetailFieldsForm({ fields, values, onChange }: DetailFieldsFormProps) {
  const theme = useTheme();
  const [open, setOpen] = useState<string | null>(null);
  const set = (key: string, value: FieldValue | undefined) => onChange({ ...values, [key]: value });
  const close = () => setOpen(null);
  return (
    <View style={{ gap: theme.spacing[3.5] }}>
      {fields.map((f) => {
        const label = f.required ? f.label : `${f.label} (optional)`;
        const value = values[f.key];
        const hint = f.help ? <AppText variant="caption" style={{ color: theme.colors.textMuted }}>{f.help}</AppText> : null;
        if (f.type === 'multi_select') {
          const picked = Array.isArray(value) ? value : [];
          return (
            <View key={f.key} style={{ gap: theme.spacing[1] }}>
              <SelectField label={label} value={shown(f, value)} placeholder="Choose any" onPress={() => setOpen(f.key)} />
              {hint}
              <MultiChoiceSheet
                visible={open === f.key}
                title={f.label}
                choices={f.options}
                selected={picked}
                onChange={(list) => set(f.key, list.length ? list : undefined)}
                onClose={close}
              />
            </View>
          );
        }
        if (f.type === 'select' || f.type === 'boolean') {
          // An optional question can be cleared again: "Not specified" is its first choice.
          const choices: Choice<string>[] = [
            ...(f.required ? [] : [{ value: NOT_SPECIFIED, label: NOT_SPECIFIED }]),
            ...(f.type === 'boolean' ? ['Yes', 'No'] : f.options).map((o) => ({ value: o, label: o })),
          ];
          const pick = (o: string) => {
            if (o === NOT_SPECIFIED) set(f.key, undefined);
            else set(f.key, f.type === 'boolean' ? o === 'Yes' : o);
            close();
          };
          return (
            <View key={f.key} style={{ gap: theme.spacing[1] }}>
              <SelectField label={label} value={shown(f, value)} onPress={() => setOpen(f.key)} />
              {hint}
              <ChoiceSheet visible={open === f.key} title={f.label} choices={choices} selected={shown(f, value) ?? NOT_SPECIFIED} onPick={pick} onClose={close} />
            </View>
          );
        }
        const number = f.type === 'number';
        return (
          <View key={f.key} style={{ gap: theme.spacing[1] }}>
            <AppTextField
              label={number && f.unit ? `${label} · ${f.unit}` : label}
              value={value === undefined ? '' : String(value)}
              onChangeText={(t) => {
                if (!number) return set(f.key, t);
                const cleaned = t.replace(/[^0-9.]/g, '');
                return set(f.key, cleaned === '' ? undefined : Number(cleaned));
              }}
              keyboardType={number ? 'decimal-pad' : 'default'}
              placeholder={f.type === 'date' ? 'YYYY-MM-DD' : undefined}
              multiline={f.type === 'long_text'}
              maxLength={f.type === 'long_text' ? 2000 : 300}
            />
            {hint}
          </View>
        );
      })}
    </View>
  );
}
