import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useAuth } from '../auth/auth-provider';
import { toast } from '../../core/toast/toast';
import { addLine, parseSavedCart, setQuantity, type CartLine } from '../../utils/shop/cart';
import type { Product } from '../../types/shop/shop';

interface Cart {
  lines: CartLine[];
  /** False until the saved cart has been read from the device. */
  ready: boolean;
  add: (product: Product, quantity?: number) => void;
  setQuantity: (productId: string, quantity: number) => void;
  clear: (productIds?: string[]) => void;
  /** Swaps in lines checked against the server (fresh prices and stock). */
  replace: (lines: CartLine[]) => void;
}

const CartContext = createContext<Cart | null>(null);

/** Each account's cart is saved under its own key, so another person signing in on the phone never sees it. */
const storageKey = (userId: string) => `cart:${userId}`;

/** The customer's cart: client state kept on the device per account (orders, once placed, live on the server). */
export function CartProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const [lines, setLines] = useState<CartLine[]>([]);
  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  const [owner, setOwner] = useState(userId);
  if (owner !== userId) { // another account: drop the last one's lines at once (reset during render, no effect)
    setOwner(userId);
    setLines([]);
  }
  const ready = !userId || loadedFor === userId;
  const warnedSaveFailed = useRef(false);

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    AsyncStorage.getItem(storageKey(userId))
      // A failed read starts an empty cart: the customer sees it empty and can add again.
      .catch(() => null)
      .then((raw) => {
        if (cancelled) return;
        // Anything added in the moment before the read finished is kept on top of the saved lines.
        setLines((now) => now.reduce((all, l) => addLine(all, l.product, l.quantity), parseSavedCart(raw)));
        setLoadedFor(userId);
      });
    return () => { cancelled = true; };
  }, [userId]);

  useEffect(() => {
    if (!userId || loadedFor !== userId) return; // never overwrite the saved cart before it has been read
    AsyncStorage.setItem(storageKey(userId), JSON.stringify(lines)).catch(() => {
      // The cart still works for this session; say once that it may not be there next time.
      if (warnedSaveFailed.current) return;
      warnedSaveFailed.current = true;
      toast('error', 'Couldn’t save your cart on this phone', 'It’s kept while the app is open.');
    });
  }, [lines, userId, loadedFor]);

  const add = useCallback((product: Product, quantity = 1) => setLines((l) => addLine(l, product, quantity)), []);
  const set = useCallback((id: string, quantity: number) => setLines((l) => setQuantity(l, id, quantity)), []);
  const clear = useCallback((ids?: string[]) => setLines((l) => (ids ? l.filter((x) => !ids.includes(x.product.id)) : [])), []);
  const replace = useCallback((next: CartLine[]) => setLines(next), []);
  const value = useMemo(() => ({ lines, ready, add, setQuantity: set, clear, replace }), [lines, ready, add, set, clear, replace]);
  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): Cart {
  const cart = useContext(CartContext);
  if (!cart) throw new Error('useCart needs a CartProvider (app/customer/_layout.tsx)');
  return cart;
}
