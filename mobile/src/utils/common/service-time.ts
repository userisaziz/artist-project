import { formatDuration } from './format';

/** What the booked-time rules need of a service: its duration, and whether that is for each unit. */
export interface TimedService {
  duration_minutes: number;
  pricing_unit: string;
  duration_per_unit: boolean;
}

/** A per-unit service whose duration is for each unit (a package never is). */
export function timedPerUnit(service: TimedService): boolean {
  return service.pricing_unit === 'per_unit' && service.duration_per_unit;
}

/** How long the artist is booked for this service, like the server works it out: the duration × the quantity when it
 *  is timed per unit, else the duration once. */
export function serviceMinutes(service: TimedService, quantity: number): number {
  return service.duration_minutes * (timedPerUnit(service) ? quantity : 1);
}

/** "40 min per person · 3 hr 20 min for 5 people" for a service timed per unit ("40 min per person" for one); the
 *  plain duration otherwise. `noun` names the unit for a count ((n) => "people"). */
export function serviceTimeLabel(service: TimedService, noun: (count: number) => string, quantity = 1): string {
  if (!timedPerUnit(service)) return formatDuration(service.duration_minutes);
  const each = `${formatDuration(service.duration_minutes)} per ${noun(1)}`;
  return quantity > 1 ? `${each} · ${formatDuration(serviceMinutes(service, quantity))} for ${quantity} ${noun(quantity)}` : each;
}
