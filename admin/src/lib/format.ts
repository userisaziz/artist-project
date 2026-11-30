import type { QuantityUnit, Service } from './types'

const inr = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 })
const when = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })

export const rupees = (paise: number) => inr.format(paise / 100)

export const duration = (minutes: number) => {
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return [h && `${h} hr`, m && `${m} min`].filter(Boolean).join(' ')
}

export const dateTime = (iso: string | null) => (iso ? when.format(new Date(iso)) : '—')

const inrCompact = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', notation: 'compact', maximumFractionDigits: 1 })
const LAKH_PAISE = 100_000 * 100

/** Full rupees below a lakh ("₹84,500"), then en-IN compact: "₹42.6L", "₹3.2Cr". */
export const rupeesShort = (paise: number) => (paise < LAKH_PAISE ? rupees(paise) : inrCompact.format(paise / 100))

const ist = new Intl.DateTimeFormat('en-IN', {
  timeZone: 'Asia/Kolkata', weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit',
})
const istTime = new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', hour: 'numeric', minute: '2-digit' })

/** Bookings are scheduled in India, so they always read in IST whatever the admin's browser zone: "Tue, 20 Oct, 11:00 am". */
export const istDateTime = (iso: string | null | undefined) => (iso ? ist.format(new Date(iso)) : '—')
export const istTimeOnly = (iso: string) => istTime.format(new Date(iso))

const dayMonth = new Intl.DateTimeFormat('en-IN', { timeZone: 'UTC', day: 'numeric', month: 'short' })

/** A YYYY-MM-DD calendar date (no time, so read as UTC to keep the day): "12 Oct". */
export const shortDate = (date: string) => dayMonth.format(new Date(date))

const monthOfYear = new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', month: 'short', year: 'numeric' })

/** "Oct 2026", in IST. */
export const monthYear = (iso: string) => monthOfYear.format(new Date(iso))

const UNIT_NAME: Record<QuantityUnit, string> = { person: 'person', piece: 'piece', box: 'box', card: 'card', hour: 'hour', set: 'set' }
const UNIT_PLURAL: Record<QuantityUnit, string> = { person: 'people', piece: 'pieces', box: 'boxes', card: 'cards', hour: 'hours', set: 'sets' }

/** "10 pieces", "1 person": a quantity in its unit (no unit: just the number). */
export const quantityOf = (quantity: number, unit: QuantityUnit | null) =>
  unit ? `${quantity} ${quantity === 1 ? UNIT_NAME[unit] : UNIT_PLURAL[unit]}` : String(quantity)

/** A service's duration as timed: "40 min per person" when a per-unit service takes it for each unit, else "3 hr". */
export function serviceDuration(
  s: Pick<Service, 'duration_minutes'> & Partial<Pick<Service, 'pricing_unit' | 'quantity_unit' | 'duration_per_unit'>>,
): string {
  if (s.pricing_unit !== 'per_unit' || !s.duration_per_unit) return duration(s.duration_minutes)
  return `${duration(s.duration_minutes)} per ${s.quantity_unit ? UNIT_NAME[s.quantity_unit] : 'unit'}`
}

/** A service's price as priced: "₹5,500" for a package, "₹500 / piece · min 10" per unit (the minimum only above 1). */
export function servicePrice(s: Pick<Service, 'price_paise' | 'pricing_unit' | 'quantity_unit' | 'min_quantity'>): string {
  if (s.pricing_unit !== 'per_unit') return rupees(s.price_paise)
  const per = ` / ${s.quantity_unit ? UNIT_NAME[s.quantity_unit] : 'unit'}`
  return `${rupees(s.price_paise)}${per}${s.min_quantity > 1 ? ` · min ${s.min_quantity}` : ''}`
}
