import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText } from '../../../src/components/common/AppText';
import { AppButton } from '../../../src/components/common/AppButton';
import { AppTextField } from '../../../src/components/common/AppTextField';
import { BackHeader } from '../../../src/components/common/BackHeader';
import { Card } from '../../../src/components/common/Card';
import { InfoRow } from '../../../src/components/common/InfoRow';
import { ErrorView, LoadingView } from '../../../src/components/common/StateViews';
import { useTheme } from '../../../src/core/theme/theme-provider';
import { useArtistPublic, useSlotFit, directoryKeys } from '../../../src/hooks/directory/directory';
import { useBookingWrite } from '../../../src/hooks/bookings/bookings';
import { useBookingCart } from '../../../src/hooks/bookings/use-booking-cart';
import { useFieldSets } from '../../../src/hooks/catalog/use-field-sets';
import { AddressPicker } from '../../../src/components/common/AddressPicker';
import { useAddressBook } from '../../../src/hooks/addresses/addresses';
import { useBookingFlow } from '../../../src/context/bookings/flow-context';
import { Breakdown } from '../../../src/components/bookings/Breakdown';
import { CartItemCard } from '../../../src/components/bookings/CartItemCard';
import { ServiceUnavailable } from '../../../src/components/bookings/ServiceUnavailable';
import { SlotFitNotice } from '../../../src/components/bookings/SlotFitNotice';
import { FieldSetsForm } from '../../../src/components/catalog/FieldSetsForm';
import { AddonPicker } from '../../../src/components/directory/AddonPicker';
import { PackagePickerSheet } from '../../../src/components/directory/PackagePickerSheet';
import { SuggestedServices } from '../../../src/components/directory/SuggestedServices';
import { suggestServices } from '../../../src/utils/directory/storefront';
import { addableServices, type CartParams } from '../../../src/utils/bookings/cart';
import { DEPOSIT_PERCENT, FREE_CANCEL_HOURS, IN_APP_PAYMENTS, freeCancelUntil, priceBreakdown } from '../../../src/utils/bookings/pricing';
import { formatWhen } from '../../../src/utils/common/time';
import { useNow } from '../../../src/hooks/common/use-now';
import { formatDuration, formatPrice } from '../../../src/utils/common/format';
import { createBooking } from '../../../src/api/bookings/bookings';
import { errorMessage } from '../../../src/core/api/error-message';
import { ApiError } from '../../../src/core/api/types';

const MAX_ADDRESS = 300;
const MAX_NOTE = 500;
const TAKEN = 'That time was just taken. Pick another slot.';

const TITLE = IN_APP_PAYMENTS ? 'Review & pay' : 'Review & request';

// Spec §2 Review (step 2 of 2): the cart (one or more of the artist's services, each with its quantity and add-ons),
// address and note, the booking questions, the breakdown, then the deposit, or (phase 1, no in-app payments) the
// request, with the artist paid directly after the service. The cart rides in the `items` param.
export default function ReviewAndPay() {
  const theme = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const client = useQueryClient();
  const write = useBookingWrite();
  const { setNotice } = useBookingFlow();
  const { artistId = '', startAt = '', ...params } = useLocalSearchParams<CartParams & { artistId: string; startAt: string }>();
  const artist = useArtistPublic(artistId);
  const cart = useBookingCart(params, artist.data?.services);
  // Adding or removing a service changes how long the booking is: the chosen start is checked again each time.
  const slot = useSlotFit(artistId, cart.serviceIds, startAt);
  const fields = useFieldSets();
  const now = useNow();
  const [address, setAddress] = useState('');
  const book = useAddressBook();
  const [pickedId, setPickedId] = useState<string | null>(null);
  const [remember, setRemember] = useState(true);
  const [note, setNote] = useState('');
  const [addressError, setAddressError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [paying, setPaying] = useState(false);
  const [adding, setAdding] = useState(false);

  const changeTime = () => router.dismissTo({ pathname: '/customer/book/[artistId]', params: { artistId, items: cart.encoded } });

  if (!artist.data || !cart.lines.length) {
    const backToArtist = () => router.dismissTo({ pathname: '/customer/artist/[id]', params: { id: artistId } });
    return (
      <View style={{ flex: 1, paddingTop: insets.top + theme.spacing.sm, paddingHorizontal: theme.spacing.md, backgroundColor: theme.colors.background }}>
        <BackHeader title={TITLE} step="Step 2 of 2" />
        {artist.isError ? <ErrorView error={artist.error} onRetry={() => { void artist.refetch(); }} /> : null}
        {artist.data ? <ServiceUnavailable artistName={artist.data.business_name} onBack={backToArtist} /> : null}
        {artist.isPending ? <LoadingView /> : null}
      </View>
    );
  }
  const services = artist.data.services;
  const addable = addableServices(services, cart.items);
  const first = services.find((s) => s.id === cart.items[0].service_id);
  const suggestions = first ? suggestServices(services, first).filter((s) => addable.includes(s)) : [];
  const money = priceBreakdown(cart.subtotal, IN_APP_PAYMENTS ? DEPOSIT_PERCENT : 0, IN_APP_PAYMENTS);
  const blocked = slot.fit === 'taken';
  const refundUntil = freeCancelUntil(Date.parse(startAt));
  const cancelLine = !IN_APP_PAYMENTS
    ? 'Nothing is paid in the app. You can cancel any time before the start.'
    : refundUntil > now
      ? `Free cancellation until ${formatWhen(refundUntil)}`
      : `This starts within ${FREE_CANCEL_HOURS} hours, so the deposit isn’t refundable if you cancel.`;

  const pay = async () => {
    if (paying || blocked) return;
    if (!address.trim()) { setAddressError('Add the address where the artist should come.'); return; }
    const answers = fields.check(cart.lines.map((l) => ({ key: l.service.id, fields: l.service.booking_fields })));
    if (!answers) return;
    setPaying(true);
    setError(null);
    try {
      const items = cart.items.map((i) => ({ ...i, answers: answers[i.service_id] }));
      const booking = await write(() => createBooking({ artist_id: artistId, start_at: startAt, address: address.trim(), note: note.trim() || null, items }));
      book.afterUse(address, pickedId, remember);
      router.replace({ pathname: '/customer/book/done', params: { id: booking.id } });
    } catch (e) {
      setPaying(false);
      if (e instanceof ApiError && e.code === 'conflict') {
        setNotice(e.message || TAKEN);
        await client.invalidateQueries({ queryKey: [...directoryKeys.all, 'availability'] });
        // Date & time shows the notice over freshly fetched slots, keeping the cart as edited here.
        changeTime();
        return;
      }
      setError(errorMessage(e));
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingTop: insets.top + theme.spacing.sm, paddingHorizontal: theme.spacing.md, paddingBottom: 120 + insets.bottom, gap: 16 }}>
        <BackHeader title={TITLE} step="Step 2 of 2" />
        <Card>
          <AppText variant="subtitle" style={{ color: theme.colors.textPrimary }}>{cart.title}</AppText>
          <AppText variant="caption" style={{ color: theme.colors.textMuted }}>{artist.data.business_name}</AppText>
          <AppText variant="label" style={{ color: theme.colors.textSecondary, marginTop: 8 }}>{`${formatWhen(startAt)} · ${formatDuration(cart.duration)}`}</AppText>
        </Card>
        <SlotFitNotice fit={slot.fit} error={slot.error} onChangeTime={changeTime} onRetry={slot.retry} />
        <AddressPicker
          choices={book.choices}
          pickedId={pickedId}
          onPick={(c) => { setPickedId(c.id); setAddress(c.address); setAddressError(null); }}
          remember={remember}
          onRememberChange={setRemember}
        />
        <AppTextField
          label="Address"
          placeholder="House, street and area"
          value={address}
          onChangeText={(v) => { setAddress(v); setPickedId(null); setAddressError(null); }}
          maxLength={MAX_ADDRESS}
          error={addressError}
        />
        <FieldSetsForm
          title="For the artist"
          sets={cart.lines.map((l) => ({ key: l.service.id, name: l.service.name, fields: l.service.booking_fields }))}
          values={fields.values}
          errors={fields.errors}
          onChange={fields.change}
        />
        <AppTextField label="Note for the artist (optional)" placeholder="Anything they should know" value={note} onChangeText={setNote} maxLength={MAX_NOTE} />
        <Card style={{ gap: theme.spacing[1.5] }}>
          <View accessibilityLabel="Your booking" style={{ gap: theme.spacing[1.5] }}>
            <AppText variant="subtitle" style={{ color: theme.colors.textPrimary }}>Your booking</AppText>
            {cart.lines.map((line) => (
              <CartItemCard
                key={line.service.id}
                line={line}
                removable={cart.items.length > 1}
                onChange={(change) => cart.update(line.service.id, change)}
                onRemove={() => cart.remove(line.service.id)}
                renderAddonPicker={(addons, picks, onChange) => <AddonPicker addons={addons} picks={picks} onChange={onChange} />}
              />
            ))}
            {addable.length ? <AppButton label="Add another service" variant="outline" onPress={() => setAdding(true)} /> : null}
            <InfoRow label="Total time" value={formatDuration(cart.duration)} />
            {cart.items.length > 1 ? <InfoRow label={`${cart.items.length} services`} value={formatPrice(cart.subtotal)} strong /> : null}
          </View>
          <Breakdown money={money} />
        </Card>
        <SuggestedServices services={suggestions} onAdd={cart.add} />
        <View style={{ gap: 4 }}>
          <AppText variant="caption" style={{ color: theme.colors.confirmedInk }}>{cancelLine}</AppText>
          <AppText variant="caption" style={{ color: theme.colors.textMuted }}>
            {IN_APP_PAYMENTS ? 'Test mode: no real payment is taken.' : `Pay ${artist.data.business_name} directly after the service.`}
          </AppText>
        </View>
        {error ? <AppText variant="caption" accessibilityRole="alert" style={{ color: theme.colors.error }}>{error}</AppText> : null}
      </ScrollView>
      <PackagePickerSheet purpose="add" visible={adding} services={addable} onPick={(s) => { cart.add(s); setAdding(false); }} onClose={() => setAdding(false)} />
      <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: theme.spacing.md, paddingTop: 12, paddingBottom: insets.bottom + 12, backgroundColor: theme.colors.surface, borderTopWidth: 1, borderTopColor: theme.colors.separator }}>
        <AppButton label={IN_APP_PAYMENTS ? `Pay deposit · ${formatPrice(money.deposit_paise)}` : 'Request booking'} loading={paying} disabled={blocked} onPress={() => { void pay(); }} />
      </View>
    </View>
  );
}
