import { useState } from 'react';
import { SlotGrid } from '../common/SlotGrid';
import { useArtistPublic, useAvailability } from '../../hooks/directory/directory';
import { useNow } from '../../hooks/common/use-now';
import { addDays, istDateKey } from '../../utils/common/time';
import { BOOKABLE_DAYS } from '../../utils/bookings/pricing';
import type { AvailabilityItem } from '../../types/directory/directory';

interface SlotPickerProps {
  artistId: string;
  /** Every service booked together, at its quantity: a slot is as long as their times added up. */
  items: readonly AvailabilityItem[];
  /** The picked start (ISO), or null. */
  value: string | null;
  onChange: (startAt: string | null) => void;
}

/** Every bookable day (today + BOOKABLE_DAYS, with a month calendar for the far ones) and the day's hourly IST
 *  slots for the services; taken ones are struck through. Opens on the artist's next free day rather than a
 *  fully booked today. Booking and rescheduling both use it. Changing the day clears the pick. */
export function SlotPicker({ artistId, items, value, onChange }: SlotPickerProps) {
  const today = istDateKey(useNow());
  const days = Array.from({ length: BOOKABLE_DAYS + 1 }, (_, i) => addDays(today, i));
  const nextFree = useArtistPublic(artistId).data?.next_free_date;
  const [picked, setPicked] = useState<string | null>(null);
  const date = picked ?? (nextFree && days.includes(nextFree) ? nextFree : today);
  const slots = useAvailability(artistId, date, items);
  return <SlotGrid days={days} date={date} onDateChange={setPicked} slots={slots} value={value} onChange={onChange} />;
}
