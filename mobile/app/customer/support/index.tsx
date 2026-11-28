import { useState } from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { HelpSupport } from '../../../src/components/support/HelpSupport';
import { BookingChoicesFooter } from '../../../src/components/support/BookingChoicesFooter';
import { useCustomerBookings } from '../../../src/hooks/bookings/bookings';
import { REPORTABLE_STEP, reportableBookings } from '../../../src/utils/support/reportable';

// Design "Help & support" (Profile → Help & support, or "Get help" on a booking with ?bookingId=). The app layer
// composes the two features: the customer's bookings become the "What's it about?" choices, a few at a time.
export default function HelpAndSupport() {
  const router = useRouter();
  const { bookingId } = useLocalSearchParams<{ bookingId?: string }>();
  const upcoming = useCustomerBookings('upcoming');
  const past = useCustomerBookings('past');
  const [limit, setLimit] = useState(REPORTABLE_STEP);
  const all = [...(past.data?.pages.flatMap((p) => p.items) ?? []), ...(upcoming.data?.pages.flatMap((p) => p.items) ?? [])];
  const bookings = reportableBookings(all, limit, bookingId);
  const moreOnServer = !!past.hasNextPage || !!upcoming.hasNextPage;
  const showMore = () => {
    setLimit((n) => n + REPORTABLE_STEP);
    // Only reach for another page once what's loaded runs out.
    if (all.length >= limit + REPORTABLE_STEP) return;
    if (past.hasNextPage && !past.isFetchingNextPage) void past.fetchNextPage();
    if (upcoming.hasNextPage && !upcoming.isFetchingNextPage) void upcoming.fetchNextPage();
  };
  return (
    <HelpSupport
      side="customer"
      bookings={bookings}
      initialBookingId={bookingId || undefined}
      bookingsFooter={
        <BookingChoicesFooter
          loading={upcoming.isPending || past.isPending}
          error={upcoming.error ?? past.error}
          onRetry={() => { void upcoming.refetch(); void past.refetch(); }}
          onShowMore={all.length > limit || moreOnServer ? showMore : undefined}
          loadingMore={past.isFetchingNextPage || upcoming.isFetchingNextPage}
        />
      }
      onOpenTicket={(id) => router.push({ pathname: '/customer/support/[id]', params: { id } })}
    />
  );
}
