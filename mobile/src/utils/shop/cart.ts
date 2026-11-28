import { z } from 'zod';
import type { OrderStatus, PaymentMethod, Product, Seller } from '../../types/shop/shop';

export { paiseToRupeesText, rupeesToPaise } from '../common/format';

export interface CartLine {
  product: Product;
  quantity: number;
}

export interface SellerGroup {
  seller: Seller;
  lines: CartLine[];
  subtotal_paise: number;
  /** Methods every product in this seller's group accepts; the customer picks one at checkout. */
  methods: PaymentMethod[];
}

export const MAX_QUANTITY = 20; // backend MAX_QUANTITY

export const METHOD_LABEL: Record<PaymentMethod, { title: string; detail: string }> = {
  pay_on_delivery: { title: 'Pay on delivery', detail: 'Cash or UPI when it arrives' },
  pay_before_shipping: { title: 'Pay the artist before shipping', detail: 'They share how to pay; it ships once paid' },
};

/** New cart with `quantity` more of `product`, capped by stock and the per-line maximum. */
export function addLine(lines: CartLine[], product: Product, quantity = 1): CartLine[] {
  const cap = Math.min(product.stock, MAX_QUANTITY);
  const existing = lines.find((l) => l.product.id === product.id);
  if (!existing) return cap > 0 ? [...lines, { product, quantity: Math.min(quantity, cap) }] : lines;
  return lines.map((l) => (l.product.id === product.id ? { ...l, quantity: Math.min(l.quantity + quantity, cap) } : l));
}

/** New cart with the line set to `quantity`; zero removes it. */
export function setQuantity(lines: CartLine[], productId: string, quantity: number): CartLine[] {
  if (quantity <= 0) return lines.filter((l) => l.product.id !== productId);
  return lines.map((l) => (l.product.id === productId ? { ...l, quantity: Math.min(quantity, l.product.stock, MAX_QUANTITY) } : l));
}

/** The cart split by seller (one order each), with each group's subtotal and the payment methods all its products accept. */
export function groupBySeller(lines: CartLine[]): SellerGroup[] {
  const groups = new Map<string, SellerGroup>();
  for (const line of lines) {
    const id = line.product.seller.id;
    const group = groups.get(id) ?? { seller: line.product.seller, lines: [], subtotal_paise: 0, methods: [...line.product.payment_methods] };
    groups.set(id, {
      ...group,
      lines: [...group.lines, line],
      subtotal_paise: group.subtotal_paise + line.product.price_paise * line.quantity,
      methods: group.methods.filter((m) => line.product.payment_methods.includes(m)),
    });
  }
  return [...groups.values()];
}

export const cartCount = (lines: CartLine[]) => lines.reduce((n, l) => n + l.quantity, 0);
export const cartTotal = (lines: CartLine[]) => lines.reduce((n, l) => n + l.product.price_paise * l.quantity, 0);

export const ORDER_STATUS: Record<OrderStatus, { label: string; tone: 'pending' | 'confirmed' | 'brand' | 'neutral' | 'danger' }> = {
  placed: { label: 'Placed', tone: 'pending' },
  confirmed: { label: 'Confirmed', tone: 'brand' },
  shipped: { label: 'Shipped', tone: 'brand' },
  delivered: { label: 'Delivered', tone: 'confirmed' },
  cancelled: { label: 'Cancelled', tone: 'neutral' },
};

/** What changed in a line when the cart was checked against the server. */
export interface CartChange {
  name: string;
  kind: 'price' | 'stock' | 'gone';
}

const buyable = (p: Product) => p.status === 'live' && p.is_active && p.stock > 0;

/** The cart with each line's product swapped for the server's copy (`fresh`: null when the product is gone; an id
 *  missing from the map couldn't be checked and is kept as it was). Lines that can't be bought any more are dropped,
 *  quantities are capped by the stock left, and every change is reported so the customer is told. */
export function reconcileCart(lines: CartLine[], fresh: Map<string, Product | null>): { lines: CartLine[]; changes: CartChange[] } {
  const changes: CartChange[] = [];
  const next: CartLine[] = [];
  for (const line of lines) {
    if (!fresh.has(line.product.id)) { next.push(line); continue; }
    const product = fresh.get(line.product.id) ?? null;
    if (!product || !buyable(product)) { changes.push({ name: line.product.name, kind: 'gone' }); continue; }
    const quantity = Math.min(line.quantity, product.stock, MAX_QUANTITY);
    if (product.price_paise !== line.product.price_paise) changes.push({ name: product.name, kind: 'price' });
    if (quantity < line.quantity) changes.push({ name: product.name, kind: 'stock' });
    next.push({ product, quantity });
  }
  return { lines: next, changes };
}

const CHANGE_WORDS: Record<CartChange['kind'], string> = {
  price: 'has a new price',
  stock: 'has fewer left, so the quantity was lowered',
  gone: 'is no longer available and was removed',
};

/** One sentence per change, for the notice at the top of the cart. */
export const changeLine = (c: CartChange) => `${c.name} ${CHANGE_WORDS[c.kind]}.`;

// Only the shape the cart relies on is checked; the product itself is refreshed from the server when the cart opens.
const savedCartSchema = z.array(z.object({
  quantity: z.number().int().positive(),
  product: z.looseObject({ id: z.string(), name: z.string(), price_paise: z.number(), stock: z.number() }),
}));

/** A cart saved on the device; a save that doesn't parse (an older app's, or corrupt) is an empty cart. */
export function parseSavedCart(raw: string | null): CartLine[] {
  if (!raw) return [];
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return []; // corrupt JSON: the customer simply sees an empty cart, nothing else reads it
  }
  const parsed = savedCartSchema.safeParse(json);
  return parsed.success ? (parsed.data as unknown as CartLine[]) : [];
}
