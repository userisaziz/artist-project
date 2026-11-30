import { useState, type ReactNode } from 'react';
import { View } from 'react-native';
import { AppText } from '../common/AppText';
import { PressableFeedback } from '../common/PressableFeedback';
import { QuantityPicker } from '../common/QuantityPicker';
import { OrderSummary } from './OrderSummary';
import { useTheme } from '../../core/theme/theme-provider';
import { quantityLabel, quantityRange, removePick } from '../../utils/bookings/addons';
import type { CartLine } from '../../utils/bookings/cart';
import { serviceTimeLabel } from '../../utils/common/service-time';
import type { BookableService, BookingAddonPick, CartItem } from '../../types/bookings/bookings';

interface CartItemCardProps {
  line: CartLine;
  /** False for the last service: a booking holds at least one. */
  removable: boolean;
  onChange: (change: Partial<Pick<CartItem, 'quantity' | 'addons'>>) => void;
  onRemove: () => void;
  /** The add-on picker to show while editing (the storefront's, composed by the screen). */
  renderAddonPicker: (addons: BookableService['addons'], picks: BookingAddonPick[], onChange: (picks: BookingAddonPick[]) => void) => ReactNode;
}

/** One service in the Review cart: its line and add-ons (removable), how long it takes (per person and in all for
 *  one timed per person), a quantity picker for a per-unit service, "Edit add-ons" and Remove. */
export function CartItemCard({ line, removable, onChange, onRemove, renderAddonPicker }: CartItemCardProps) {
  const theme = useTheme();
  const [editing, setEditing] = useState(false);
  const { service, item } = line;
  const perUnit = service.pricing_unit === 'per_unit';
  const hasAddons = service.addons.length > 0;
  const setPicks = (picks: BookingAddonPick[]) => onChange({ addons: picks });
  const range = quantityRange(service);
  const editLabel = editing ? 'Done' : line.addons.length ? 'Edit add-ons' : 'Add add-ons';
  return (
    <View accessibilityLabel={service.name} style={{ gap: theme.spacing[1.5], paddingVertical: theme.spacing[2], borderBottomWidth: 1, borderBottomColor: theme.colors.separator }}>
      <OrderSummary
        label={`${service.name} line`}
        lines={[{
          key: service.id,
          serviceName: service.name,
          servicePaise: line.service_paise,
          quantityLabel: quantityLabel(item.quantity, service.quantity_unit, perUnit),
          addons: line.addons.map((l) => ({ id: l.addon.id, name: l.addon.name, per_person: l.addon.per_person, guests: l.guests, line_paise: l.line_paise })),
        }]}
        onRemove={hasAddons ? (id) => setPicks(removePick(item.addons, id)) : undefined}
      />
      <AppText variant="caption" style={{ color: theme.colors.textMuted }}>{serviceTimeLabel(service, range.noun, item.quantity)}</AppText>
      {perUnit ? (
        <QuantityPicker value={Math.max(item.quantity, range.min)} min={range.min} max={range.max} noun={range.noun} onChange={(quantity) => onChange({ quantity })} />
      ) : null}
      {hasAddons || removable ? (
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          {hasAddons ? (
            <PressableFeedback
              accessibilityRole="button"
              accessibilityLabel={`${editLabel} for ${service.name}`}
              accessibilityState={{ expanded: editing }}
              onPress={() => setEditing((v) => !v)}
              hitSlop={theme.spacing[2]}
            >
              <AppText variant="label" size="lg" style={{ color: theme.colors.brand }}>{editLabel}</AppText>
            </PressableFeedback>
          ) : <View />}
          {removable ? (
            <PressableFeedback accessibilityRole="button" accessibilityLabel={`Remove ${service.name} from the booking`} onPress={onRemove} hitSlop={theme.spacing[2]}>
              <AppText variant="label" style={{ color: theme.colors.textSecondary }}>Remove</AppText>
            </PressableFeedback>
          ) : null}
        </View>
      ) : null}
      {editing ? renderAddonPicker(service.addons, item.addons, setPicks) : null}
    </View>
  );
}
