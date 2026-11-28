import { useLocalSearchParams, useRouter } from 'expo-router';
import { ArtistEnquiryDetail } from '../../../src/components/quotes/ArtistEnquiryDetail';
import { useChatOpener } from '../../../src/hooks/chat/chat';

// An enquiry, from Enquiries or a notification.
export default function ArtistEnquiry() {
  const router = useRouter();
  const { id = '' } = useLocalSearchParams<{ id: string }>();
  const chat = useChatOpener('artist');
  return (
    <ArtistEnquiryDetail
      enquiryId={id}
      onOpenBooking={(bookingId) => router.push({ pathname: '/artist/booking/[id]', params: { id: bookingId } })}
      onMessage={(bookingId) => { void chat.open(bookingId); }}
      isOpeningChat={chat.openingId !== undefined}
    />
  );
}
