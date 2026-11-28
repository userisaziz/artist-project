import { useLocalSearchParams, useRouter } from 'expo-router';
import { CustomerEnquiryDetail } from '../../../src/components/quotes/CustomerEnquiryDetail';
import { useEnquiry } from '../../../src/hooks/quotes/quotes';
import { useChatOpener } from '../../../src/hooks/chat/chat';

// A quote request, from My quotes or a notification.
export default function EnquiryDetail() {
  const router = useRouter();
  const { id = '' } = useLocalSearchParams<{ id: string }>();
  const chat = useChatOpener('customer');
  const artistId = useEnquiry(id).data?.artist.id; // same query the detail reads: no extra request
  return (
    <CustomerEnquiryDetail
      enquiryId={id}
      onAccept={() => router.push({ pathname: '/customer/enquiries/[id]/accept', params: { id } })}
      onOpenBooking={(bookingId) => router.push({ pathname: '/customer/booking/[id]', params: { id: bookingId } })}
      onMessageArtist={artistId ? () => { void chat.open(artistId); } : undefined}
      messaging={!!artistId && chat.openingId === artistId}
      onViewArtist={artistId ? () => router.push({ pathname: '/customer/artist/[id]', params: { id: artistId } }) : undefined}
    />
  );
}
