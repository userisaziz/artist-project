import { useLocalSearchParams, useRouter } from 'expo-router';
import { ServiceDetail } from '../../../../../src/components/directory/ServiceDetail';
import { useChatOpener } from '../../../../../src/hooks/chat/chat';
import { encodeAddonPicks } from '../../../../../src/utils/bookings/addons';

// Design "Service detail": opened from a package on the storefront; "Check availability" opens Date & time, a
// made-to-order service's "Request a quote" opens an enquiry about it, and a package's "Booking for more people?"
// opens the chat with the artist (the chat feature, composed in here).
export default function ServiceScreen() {
  const { id = '', serviceId = '' } = useLocalSearchParams<{ id: string; serviceId: string }>();
  const router = useRouter();
  const chat = useChatOpener('customer');
  return (
    <ServiceDetail
      artistId={id}
      serviceId={serviceId}
      onCheckAvailability={(service, addons, quantity) =>
        router.push({ pathname: '/customer/book/[artistId]', params: { artistId: id, serviceId: service.id, addons: encodeAddonPicks(addons), qty: String(quantity) } })}
      onRequestQuote={(service, addons, quantity) =>
        router.push({ pathname: '/customer/enquiry/new/[artistId]', params: { artistId: id, serviceId: service.id, qty: String(quantity), addons: encodeAddonPicks(addons) } })}
      onMessageArtist={() => { void chat.open(id); }}
      messaging={chat.openingId === id}
    />
  );
}
