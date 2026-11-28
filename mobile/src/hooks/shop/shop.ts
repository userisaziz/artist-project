import { useEffect, useRef, useState } from 'react';
import { keepPreviousData, useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as shopApi from '../../api/shop/shop';
import { useAuth } from '../../context/auth/auth-provider';
import { useCart } from '../../context/shop/cart-context';
import { ApiError } from '../../core/api/types';
import { reconcileCart, type CartChange } from '../../utils/shop/cart';
import type { Order, OrderInput, Product, ProductInput, ShopCategory, ShopSettings } from '../../types/shop/shop';

// Keyed by user id, so another account on the device never sees cached orders.
const shopKeys = {
  all: ['shop'] as const,
  products: (userId: string | undefined, category: ShopCategory | null, q: string) => ['shop', userId, 'products', category, q] as const,
  product: (userId: string | undefined, id: string) => ['shop', userId, 'product', id] as const,
  orders: (userId: string | undefined) => ['shop', userId, 'orders'] as const,
  order: (userId: string | undefined, id: string) => ['shop', userId, 'order', id] as const,
  mine: (userId: string | undefined) => ['shop', userId, 'mine'] as const,
};

export function useProducts(category: ShopCategory | null, q: string) {
  const { user } = useAuth();
  return useInfiniteQuery({
    queryKey: shopKeys.products(user?.id, category, q),
    queryFn: ({ pageParam }) => shopApi.listProducts(category, q, pageParam),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.next_cursor,
    placeholderData: keepPreviousData,
    enabled: !!user,
  });
}

export function useProduct(id: string) {
  const { user } = useAuth();
  return useQuery({ queryKey: shopKeys.product(user?.id, id), queryFn: () => shopApi.getProduct(id), enabled: !!user && !!id });
}

export interface CartCheck {
  /** Lines that changed (new price, less stock, gone) since they were added. */
  changes: CartChange[];
  /** Some products couldn't be checked (offline, server error); the order is still checked when it's placed. */
  failed: boolean;
}

/** When the cart opens: re-reads every product in it (once the saved cart has loaded), swaps in the server's prices
 *  and stock, drops what can't be bought any more, and reports what changed. */
export function useCartCheck(): CartCheck {
  const { user } = useAuth();
  const client = useQueryClient();
  const { ready, lines, replace } = useCart();
  const [check, setCheck] = useState<CartCheck>({ changes: [], failed: false });
  const started = useRef(false);
  const latest = useRef(lines); // the lines when the answers arrive, so a tap made meanwhile isn't lost
  useEffect(() => { latest.current = lines; }, [lines]);

  useEffect(() => {
    if (!ready || started.current) return;
    started.current = true; // only what was in the cart when it opened; lines added later are already fresh
    if (!lines.length) return;
    const ids = lines.map((l) => l.product.id);
    void Promise.allSettled(ids.map((id) => client.fetchQuery({ queryKey: shopKeys.product(user?.id, id), queryFn: () => shopApi.getProduct(id), staleTime: 0 })))
      .then((results) => {
        const fresh = new Map<string, Product | null>();
        let failed = false;
        results.forEach((r, i) => {
          if (r.status === 'fulfilled') fresh.set(ids[i], r.value);
          else if (r.reason instanceof ApiError && r.reason.status === 404) fresh.set(ids[i], null); // taken down
          else failed = true; // shown under the cart; the server re-checks everything when the order is placed
        });
        const result = reconcileCart(latest.current, fresh);
        if (fresh.size) replace(result.lines);
        setCheck({ changes: result.changes, failed });
      });
  }, [ready, lines, client, user?.id, replace]);

  return check;
}

export function usePlaceOrder() {
  const { user } = useAuth();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: OrderInput) => shopApi.placeOrder(input),
    onSuccess: () => client.invalidateQueries({ queryKey: ['shop', user?.id] }), // stock and orders changed
  });
}

export function useMyOrders() {
  const { user } = useAuth();
  return useInfiniteQuery({
    queryKey: shopKeys.orders(user?.id),
    queryFn: ({ pageParam }) => shopApi.listMyOrders(pageParam),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.next_cursor,
    enabled: !!user,
  });
}

export function useMyOrder(id: string) {
  const { user } = useAuth();
  return useQuery({ queryKey: shopKeys.order(user?.id, id), queryFn: () => shopApi.getMyOrder(id), enabled: !!user && !!id });
}

export function useCancelOrder(id: string) {
  const { user } = useAuth();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (reason: string | null) => shopApi.cancelMyOrder(id, reason),
    onSuccess: (order) => {
      client.setQueryData(shopKeys.order(user?.id, id), order);
      return client.invalidateQueries({ queryKey: shopKeys.orders(user?.id) });
    },
  });
}

// --- the artist's own shop --------------------------------------------------------------------------

export function useShopSettings() {
  const { user } = useAuth();
  return useQuery({ queryKey: [...shopKeys.mine(user?.id), 'settings'], queryFn: shopApi.getShopSettings, enabled: !!user });
}

export function useSaveShopSettings() {
  const { user } = useAuth();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: ShopSettings) => shopApi.saveShopSettings(body),
    onSuccess: (settings) => {
      client.setQueryData([...shopKeys.mine(user?.id), 'settings'], settings);
      return client.invalidateQueries({ queryKey: [...shopKeys.mine(user?.id), 'products'] }); // inherited methods changed
    },
  });
}

export function useMyProducts() {
  const { user } = useAuth();
  return useInfiniteQuery({
    queryKey: [...shopKeys.mine(user?.id), 'products'],
    queryFn: ({ pageParam }) => shopApi.listMyProducts(pageParam),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.next_cursor,
    enabled: !!user,
  });
}

/** One of the artist's own products, from the My shop list it was opened from. */
export function useMyProduct(id: string) {
  const products = useMyProducts();
  const product = products.data?.pages.flatMap((p) => p.items).find((p) => p.id === id);
  return { product, isPending: products.isPending, isError: products.isError, error: products.error, refetch: products.refetch };
}

export function useShopSummary() {
  const { user } = useAuth();
  return useQuery({ queryKey: [...shopKeys.mine(user?.id), 'summary'], queryFn: shopApi.getShopSummary, enabled: !!user });
}

export function useShopOrders(view: Parameters<typeof shopApi.listShopOrders>[0]) {
  const { user } = useAuth();
  return useInfiniteQuery({
    queryKey: [...shopKeys.mine(user?.id), 'orders', view],
    queryFn: ({ pageParam }) => shopApi.listShopOrders(view, pageParam),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.next_cursor,
    enabled: !!user,
  });
}

/** Creating, editing and order steps all refresh the artist's shop lists and summary. */
function useShopWrite<TArgs>(fn: (args: TArgs) => Promise<unknown>) {
  const { user } = useAuth();
  const client = useQueryClient();
  return useMutation({ mutationFn: fn, onSuccess: () => client.invalidateQueries({ queryKey: shopKeys.mine(user?.id) }) });
}

export const useCreateProduct = () => useShopWrite((input: ProductInput) => shopApi.createProduct(input));
export const useUpdateProduct = () =>
  useShopWrite(({ id, patch }: { id: string; patch: Parameters<typeof shopApi.updateProduct>[1] }) => shopApi.updateProduct(id, patch));
export const useOrderStep = () =>
  useShopWrite(({ order, step, body }: { order: Order; step: shopApi.OrderStep; body?: { tracking?: string | null; reason?: string | null } }) =>
    shopApi.stepOrder(order.id, step, body));
