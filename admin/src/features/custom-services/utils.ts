import { rupees } from '@/lib/format'
import type { CustomServiceItem } from '@/lib/types'

/** "₹1,500" for a package; "₹500 per piece, min 10" when the service is priced per unit. */
export function priceLabel(item: Pick<CustomServiceItem, 'price_paise' | 'pricing_unit' | 'quantity_unit' | 'min_quantity'>): string {
  const price = rupees(item.price_paise)
  if (item.pricing_unit !== 'per_unit') return price
  const unit = item.quantity_unit ? ` per ${item.quantity_unit}` : ' each'
  const min = item.min_quantity && item.min_quantity > 1 ? `, min ${item.min_quantity}` : ''
  return `${price}${unit}${min}`
}
