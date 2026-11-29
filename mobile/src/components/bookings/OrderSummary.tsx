import { View } from 'react-native';
import { AppText } from '../common/AppText';
import { Icon } from '../common/Icon';
import { InfoRow } from '../common/InfoRow';
import { PressableFeedback } from '../common/PressableFeedback';
import { useTheme } from '../../core/theme/theme-provider';
import { formatPrice } from '../../utils/common/format';
import { addonLineLabel } from '../../utils/bookings/addons';

export interface SummaryAddon {
  /** Set when the line can be removed (before the request is sent). */
  id?: string;
  name: string;
  per_person: boolean;
  guests: number;
  line_paise: number;
}

/** One service on the order: its line (unit price × quantity) and its add-ons. */
export interface SummaryLine {
  key: string;
  serviceName: string;
  servicePaise: number;
  /** For a per-unit service, what was booked: the line reads "× 30 boxes". */
  quantityLabel?: string;
  addons: SummaryAddon[];
}

interface OrderSummaryProps {
  lines: SummaryLine[];
  /** Shows a remove control on each add-on line, like a cart. */
  onRemove?: (addonId: string) => void;
  /** What a screen reader calls the summary. */
  label?: string;
}

/** What is being booked, line by line: each service, its add-ons (× guests) and the total of them all. */
export function OrderSummary({ lines, onRemove, label = 'Your booking' }: OrderSummaryProps) {
  const theme = useTheme();
  const addons = lines.flatMap((l) => l.addons);
  const total = lines.reduce((sum, l) => sum + l.servicePaise + l.addons.reduce((s, a) => s + a.line_paise, 0), 0);
  const noun = lines.length > 1 ? 'Services' : 'Service';
  return (
    <View accessibilityLabel={label} style={{ gap: theme.spacing[0.5] }}>
      {lines.map((line) => (
        <View key={line.key} style={{ gap: theme.spacing[0.5] }}>
          <InfoRow label={line.quantityLabel ? `${line.serviceName} × ${line.quantityLabel}` : line.serviceName} value={formatPrice(line.servicePaise)} />
          {line.addons.map((a) => <AddonRow key={a.id ?? a.name} addon={a} onRemove={onRemove} />)}
        </View>
      ))}
      {onRemove && !addons.length ? (
        <AppText variant="caption" style={{ color: theme.colors.textMuted }}>No add-ons picked.</AppText>
      ) : null}
      <View style={{ height: 1, backgroundColor: theme.colors.separator, marginVertical: theme.spacing[1.5] }} />
      <InfoRow label={addons.length ? `${noun} + add-ons` : noun} value={formatPrice(total)} strong />
    </View>
  );
}

function AddonRow({ addon, onRemove }: { addon: SummaryAddon; onRemove?: (addonId: string) => void }) {
  const theme = useTheme();
  const label = addonLineLabel(addon);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing[2] }}>
      <View style={{ flex: 1 }}>
        <InfoRow label={`+ ${label}`} value={formatPrice(addon.line_paise)} />
      </View>
      {onRemove && addon.id ? (
        <PressableFeedback
          accessibilityRole="button"
          accessibilityLabel={`Remove ${label}`}
          onPress={() => { if (addon.id) onRemove(addon.id); }}
          hitSlop={theme.spacing[3]}
          style={{ width: theme.spacing[6], height: theme.spacing[6], borderRadius: theme.radii.pill, backgroundColor: theme.colors.neutralSoft, alignItems: 'center', justifyContent: 'center' }}
        >
          <Icon name="close" size={14} color={theme.colors.textSecondary} />
        </PressableFeedback>
      ) : null}
    </View>
  );
}
