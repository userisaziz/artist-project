import { View } from 'react-native';
import { AppText } from '../common/AppText';
import { useTheme } from '../../core/theme/theme-provider';
import { formatWhen } from '../../utils/common/time';
import { bookingTimeline } from '../../utils/bookings/timeline';
import type { Booking } from '../../types/bookings/bookings';

const DOT = 10;

/** The booking's history as a short vertical timeline: done steps filled with their time, steps ahead hollow. */
export function BookingTimeline({ booking }: { booking: Booking }) {
  const theme = useTheme();
  const steps = bookingTimeline(booking);
  return (
    <View accessibilityLabel="Booking status history" style={{ gap: theme.spacing[3] }}>
      {steps.map((step) => {
        const done = step.at !== null;
        const ink = step.ended ? theme.colors.error : done ? theme.colors.brand : theme.colors.border;
        return (
          <View key={step.key} accessible accessibilityLabel={done && step.at ? `${step.label}, ${formatWhen(step.at)}` : `${step.label}, not yet`} style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing[3] }}>
            <View style={{ width: DOT, height: DOT, borderRadius: DOT / 2, borderWidth: 2, borderColor: ink, backgroundColor: done ? ink : 'transparent' }} />
            <AppText variant="label" style={{ flex: 1, color: done ? theme.colors.textPrimary : theme.colors.textMuted }}>{step.label}</AppText>
            {step.at ? <AppText variant="caption" style={{ color: theme.colors.textMuted }}>{formatWhen(step.at)}</AppText> : null}
          </View>
        );
      })}
    </View>
  );
}
