import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText } from '../../../src/components/common/AppText';
import { AppButton } from '../../../src/components/common/AppButton';
import { BackHeader } from '../../../src/components/common/BackHeader';
import { ErrorView, LoadingView } from '../../../src/components/common/StateViews';
import { ServiceUnavailable } from '../../../src/components/bookings/ServiceUnavailable';
import { useTheme } from '../../../src/core/theme/theme-provider';
import { useArtistPublic, useStillAvailable } from '../../../src/hooks/directory/directory';
import { SlotPicker } from '../../../src/components/directory/SlotPicker';
import { useBookingFlow } from '../../../src/context/bookings/flow-context';
import { useBookingCart } from '../../../src/hooks/bookings/use-booking-cart';
import { formatWhen } from '../../../src/utils/common/time';
import { formatPrice, formatDuration } from '../../../src/utils/common/format';
import { addonCountLabel } from '../../../src/utils/bookings/addons';
import type { CartParams } from '../../../src/utils/bookings/cart';

// Spec §2 Date & time (step 1 of 2): a strip of every bookable day (plus a month calendar) and the day's hourly IST slots; taken ones are struck through.
// The cart (one or more of the artist's services) rides in the params; the slots fit all of them back to back.
export default function DateTimeScreen() {
  const theme = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { artistId = '', ...params } = useLocalSearchParams<CartParams & { artistId: string }>();
  const [startAt, setStartAt] = useState<string | null>(null);
  const { notice, setNotice } = useBookingFlow();
  const artist = useArtistPublic(artistId);
  // Made-to-order services are quoted, not booked by slot; a link to one (or to a removed service) leaves an empty cart.
  const cart = useBookingCart(params, artist.data?.services);
  const ready = cart.items.length > 0;
  const extras = addonCountLabel(cart.addonCount);
  // A slot that turned out to be taken (refetch after a conflict) is no longer a choice.
  const chosen = useStillAvailable(artistId, cart.serviceIds, startAt);

  const pickSlot = (s: string | null) => { setStartAt(s); if (s) setNotice(null); };
  const backToArtist = () => router.dismissTo({ pathname: '/customer/artist/[id]', params: { id: artistId } });

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + theme.spacing.sm, paddingHorizontal: theme.spacing.md, paddingBottom: 140 + insets.bottom }}>
        <BackHeader title="Date & time" step="Step 1 of 2" />
        {ready ? (
          <AppText variant="body" style={{ color: theme.colors.textSecondary, marginTop: 8 }}>
            {`${cart.title} · ${formatDuration(cart.duration)} with ${artist.data?.business_name ?? ''}`}
          </AppText>
        ) : null}
        {notice ? (
          <View accessibilityLiveRegion="polite" style={{ marginTop: 12, borderRadius: theme.radii.md, backgroundColor: theme.colors.pendingSoft, padding: 12 }}>
            <AppText variant="label" style={{ color: theme.colors.pendingInk }}>{notice}</AppText>
          </View>
        ) : null}

        {artist.isPending ? <LoadingView label="Loading the artist" /> : null}
        {artist.isError ? <ErrorView error={artist.error} onRetry={() => { void artist.refetch(); }} /> : null}
        {artist.data && !ready ? <ServiceUnavailable artistName={artist.data.business_name} onBack={backToArtist} /> : null}
        {ready ? <SlotPicker artistId={artistId} serviceIds={cart.serviceIds} value={startAt} onChange={pickSlot} /> : null}
      </ScrollView>

      {ready ? (
        <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: theme.spacing.md, paddingTop: 12, paddingBottom: insets.bottom + 12, backgroundColor: theme.colors.surface, borderTopWidth: 1, borderTopColor: theme.colors.separator, gap: 10 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <AppText variant="subtitle" style={{ color: chosen ? theme.colors.textPrimary : theme.colors.textMuted }}>{chosen ? formatWhen(chosen) : 'Pick a time'}</AppText>
            <View accessible accessibilityLabel={`Total ${formatPrice(cart.subtotal)}${extras ? `, includes ${extras}` : ''}`} style={{ alignItems: 'flex-end' }}>
              <AppText variant="subtitle" style={{ color: theme.colors.brand }}>{formatPrice(cart.subtotal)}</AppText>
              <AppText variant="caption" style={{ color: theme.colors.textMuted }}>{extras ? `incl. ${extras}` : cart.items.length > 1 ? `${cart.items.length} services` : 'Service only'}</AppText>
            </View>
          </View>
          <AppButton
            label="Continue"
            disabled={!chosen}
            onPress={() => { if (chosen) router.push({ pathname: '/customer/book/review', params: { artistId, items: cart.encoded, startAt: chosen } }); }}
          />
        </View>
      ) : null}
    </View>
  );
}
