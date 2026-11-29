import { View } from 'react-native';
import { PressableFeedback } from '../common/PressableFeedback';
import { AppText } from '../common/AppText';
import { Icon } from '../common/Icon';
import { useTheme } from '../../core/theme/theme-provider';
import { formatPrice } from '../../utils/common/format';
import { servicePriceLabel } from '../../utils/directory/storefront';
import type { PublicService } from '../../types/directory/directory';

interface SuggestedServicesProps {
  services: PublicService[];
  /** Booking review: each row adds that service to the booking ("+ Add"). */
  onAdd?: (service: PublicService) => void;
  /** Quote request: each row is ticked to be quoted in the same enquiry. */
  picked?: string[];
  onToggle?: (service: PublicService) => void;
}

/** "Goes well with": more of the artist's services, shown while reviewing a booking or asking for a quote. Rows
 *  add the service to the booking or tick it into the quote. Nothing when there are none. */
export function SuggestedServices({ services, onAdd, picked, onToggle }: SuggestedServicesProps) {
  const theme = useTheme();
  if (!services.length) return null;
  const ticking = onToggle !== undefined;
  return (
    <View style={{ gap: theme.spacing[2] }}>
      <AppText variant="subtitle" accessibilityRole="header" style={{ color: theme.colors.textPrimary }}>Goes well with</AppText>
      {ticking ? <AppText variant="caption" style={{ color: theme.colors.textMuted }}>Tick any you’d like priced in the same quote.</AppText> : null}
      {services.map((s) => {
        const on = picked?.includes(s.id) ?? false;
        const price = servicePriceLabel(s, formatPrice);
        return (
          <PressableFeedback
            key={s.id}
            accessibilityRole={ticking ? 'checkbox' : 'button'}
            accessibilityState={ticking ? { checked: on } : undefined}
            accessibilityLabel={ticking ? `Ask about ${s.name} too, ${price}` : `Add ${s.name} to the booking, ${price}`}
            onPress={() => (ticking ? onToggle(s) : onAdd?.(s))}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: theme.spacing[3],
              padding: theme.spacing[3],
              borderRadius: theme.radii.lg,
              borderWidth: on ? 2 : 1,
              borderColor: on ? theme.colors.brand : theme.colors.separator,
              backgroundColor: theme.colors.surface,
            }}
          >
            <View style={{ flex: 1 }}>
              <AppText variant="label" style={{ color: theme.colors.textPrimary }}>{s.name}</AppText>
              <AppText variant="caption" style={{ color: theme.colors.textMuted }}>{price}</AppText>
            </View>
            {ticking ? (
              <Icon name={on ? 'check' : 'plus'} size={18} color={theme.colors.brand} />
            ) : (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing[1] }}>
                <Icon name="plus" size={16} color={theme.colors.brand} />
                <AppText variant="label" style={{ color: theme.colors.brand }}>Add</AppText>
              </View>
            )}
          </PressableFeedback>
        );
      })}
    </View>
  );
}
