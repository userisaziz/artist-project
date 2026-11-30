import { View } from 'react-native';
import { PressableFeedback } from './PressableFeedback';
import { AppText } from './AppText';
import { AppButton } from './AppButton';
import { BottomSheet } from './BottomSheet';
import { Icon } from './Icon';
import { useTheme } from '../../core/theme/theme-provider';

interface MultiChoiceSheetProps {
  visible: boolean;
  title: string;
  choices: string[];
  selected: string[];
  onChange: (selected: string[]) => void;
  onClose: () => void;
}

const BOX = 22;

/** A bottom sheet of ticked rows for a question with several answers; each tap applies at once, Done closes. */
export function MultiChoiceSheet({ visible, title, choices, selected, onChange, onClose }: MultiChoiceSheetProps) {
  const theme = useTheme();
  const toggle = (c: string) => onChange(selected.includes(c) ? selected.filter((x) => x !== c) : [...selected, c]);
  return (
    <BottomSheet visible={visible} title={title} onClose={onClose} footer={<AppButton label="Done" onPress={onClose} />}>
      <View>
        {choices.map((c) => {
          const on = selected.includes(c);
          return (
            <PressableFeedback
              key={c}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: on }}
              accessibilityLabel={c}
              onPress={() => toggle(c)}
              style={{ minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: theme.spacing[3], borderBottomWidth: 1, borderColor: theme.colors.separator }}
            >
              <View
                style={{
                  width: BOX, height: BOX, borderRadius: theme.radii.sm, alignItems: 'center', justifyContent: 'center',
                  borderWidth: on ? 0 : 1.5, borderColor: theme.colors.fieldEdge, backgroundColor: on ? theme.colors.brand : theme.colors.surface,
                }}
              >
                {on ? <Icon name="check" size={14} color={theme.colors.textOnBrand} /> : null}
              </View>
              <AppText variant="body" style={{ flex: 1, color: theme.colors.textPrimary }}>{c}</AppText>
            </PressableFeedback>
          );
        })}
      </View>
    </BottomSheet>
  );
}
