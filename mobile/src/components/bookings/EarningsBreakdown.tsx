import { View } from 'react-native';
import { AppText } from '../common/AppText';
import { Card } from '../common/Card';
import { InfoRow } from '../common/InfoRow';
import { InlineRetry } from '../common/InlineRetry';
import { LoadingView } from '../common/StateViews';
import { useTheme } from '../../core/theme/theme-provider';
import { useArtistBookings, useArtistBookingsInRange } from '../../hooks/bookings/bookings';
import { useNow } from '../../hooks/common/use-now';
import { earningsSummary } from '../../utils/bookings/pricing';
import { formatPrice } from '../../utils/common/format';
import { istDateKey, monthRange } from '../../utils/common/time';

/** Earnings: this month's completed bookings split into service value, commission and what the artist kept,
 *  and what confirmed bookings not yet completed will add. Both read booking lists the app already loads
 *  (the calendar's month and the Upcoming list), so they share those caches. */
export function EarningsBreakdown() {
  const theme = useTheme();
  const today = istDateKey(useNow());
  const { from, to } = monthRange(Number(today.slice(0, 4)), Number(today.slice(5, 7)));
  const month = useArtistBookingsInRange(from, to);
  const upcoming = useArtistBookings('upcoming');
  const done = earningsSummary((month.data ?? []).filter((b) => b.status === 'completed'));
  const pending = earningsSummary(upcoming.data?.pages.flatMap((p) => p.items) ?? []);
  const more = upcoming.hasNextPage ? '+' : '';

  return (
    <View style={{ gap: theme.spacing[3], marginBottom: theme.spacing[3] }}>
      <Card>
        <AppText variant="label" style={{ color: theme.colors.textPrimary }}>This month</AppText>
        {month.data ? (
          <>
            <InfoRow label={`Completed bookings (${done.count})`} value={formatPrice(done.subtotal_paise)} />
            <InfoRow label="Platform commission" value={`− ${formatPrice(done.commission_paise)}`} />
            <InfoRow label="You kept" value={formatPrice(done.earning_paise)} strong tint={theme.colors.brand} />
          </>
        ) : month.isError ? (
          <InlineRetry message="Couldn’t load this month." error={month.error} onRetry={() => { void month.refetch(); }} retryLabel="Retry this month" />
        ) : <LoadingView label="Loading this month" shape="spinner" />}
        {month.data && month.isError ? (
          <InlineRetry message="Couldn’t refresh this month." error={month.error} onRetry={() => { void month.refetch(); }} retryLabel="Retry this month" />
        ) : null}
      </Card>
      <Card>
        <AppText variant="label" style={{ color: theme.colors.textPrimary }}>Pending</AppText>
        {upcoming.data ? (
          <>
            <InfoRow label={`Confirmed, not completed yet (${pending.count}${more})`} value={`${formatPrice(pending.earning_paise)}${more}`} strong />
            <AppText variant="caption" style={{ color: theme.colors.textMuted }}>What you’ll keep once these are done, after commission.</AppText>
          </>
        ) : upcoming.isError ? (
          <InlineRetry message="Couldn’t load pending bookings." error={upcoming.error} onRetry={() => { void upcoming.refetch(); }} retryLabel="Retry pending bookings" />
        ) : <LoadingView label="Loading pending bookings" shape="spinner" />}
        {upcoming.data && upcoming.isError ? (
          <InlineRetry message="Couldn’t refresh pending bookings." error={upcoming.error} onRetry={() => { void upcoming.refetch(); }} retryLabel="Retry pending bookings" />
        ) : null}
      </Card>
    </View>
  );
}
