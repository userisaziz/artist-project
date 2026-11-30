import { useCallback } from 'react';
import { keepPreviousData, useInfiniteQuery, useQuery, useQueryClient, type InfiniteData } from '@tanstack/react-query';
import * as directoryApi from '../../api/directory/directory';
import { istDateKey } from '../../utils/common/time';
import type { DirectoryFilter } from '../../api/directory/directory';
import type { ArtistCard, ArtistCardPage, AvailabilityItem, CustomerPlace } from '../../types/directory/directory';

const PAGE_SIZE = 20;

const placeKey = (place: CustomerPlace | null) =>
  [place?.city ?? null, place?.coords?.latitude ?? null, place?.coords?.longitude ?? null] as const;

export const directoryKeys = {
  all: ['directory'] as const,
  list: (categoryId: number | null, q: string, place: CustomerPlace | null) =>
    ['directory', 'list', categoryId, q, ...placeKey(place)] as const,
  topRated: (place: CustomerPlace | null) => ['directory', 'top-rated', ...placeKey(place)] as const,
  search: (filter: ExploreSearch) => ['directory', 'search', filter] as const,
  artist: (id: string) => ['directory', 'artist', id] as const,
  availability: (artistId: string, date: string, items: readonly AvailabilityItem[]) =>
    ['directory', 'availability', artistId, date, items.map((i) => `${i.service_id}×${i.quantity}`)] as const,
};

/** GET /artists, page by page (Home's carousels). With a point (the phone's position or a searched area) the server
 *  keeps to a radius around it, nearest first, and the city is left out; otherwise the place's city filters. A new place
 *  keeps the old artists on screen until its own answer arrives. */
export function useArtistList(categoryId: number | null = null, q = '', place: CustomerPlace | null = null) {
  const point = place?.coords ?? null;
  return useInfiniteQuery({
    queryKey: directoryKeys.list(categoryId, q, place),
    queryFn: ({ pageParam }) => directoryApi.listArtists({
      category_id: categoryId,
      q: q || undefined,
      city: point ? undefined : place?.city ?? undefined,
      near_lat: point?.latitude ?? null,
      near_lng: point?.longitude ?? null,
      sort: point ? 'nearest' : undefined,
      limit: PAGE_SIZE,
      cursor: pageParam,
    }),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.next_cursor,
    placeholderData: keepPreviousData,
  });
}

/** Home's "Top rated": the best rated artists around the place, from the server's rating sort (unrated ones last, so
 *  they are dropped here). Same place rules as useArtistList. */
export function useTopRatedArtists(place: CustomerPlace | null, count: number) {
  const point = place?.coords ?? null;
  return useQuery({
    queryKey: directoryKeys.topRated(place),
    queryFn: () => directoryApi.listArtists({
      city: point ? undefined : place?.city ?? undefined,
      near_lat: point?.latitude ?? null,
      near_lng: point?.longitude ?? null,
      sort: 'rating',
      limit: count,
    }),
    select: (page) => page.items.filter((a) => a.rating !== null && a.review_count > 0),
    placeholderData: keepPreviousData,
  });
}

/** Explore's search: every GET /artists filter except paging. */
export type ExploreSearch = Omit<DirectoryFilter, 'limit' | 'cursor'>;

/** GET /artists with Explore's filters and sort, page by page; `total` rides on every page. Each keystroke or chip
 *  keeps the current artists on screen (`isPlaceholderData`) until the new answer arrives. */
export function useArtistSearch(search: ExploreSearch) {
  return useInfiniteQuery({
    queryKey: directoryKeys.search(search),
    queryFn: ({ pageParam }) => directoryApi.listArtists({ ...search, limit: PAGE_SIZE, cursor: pageParam }),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.next_cursor,
    placeholderData: keepPreviousData,
  });
}

export function useArtistPublic(id: string) {
  return useQuery({ queryKey: directoryKeys.artist(id), queryFn: () => directoryApi.getArtist(id), enabled: !!id });
}

/** The artist's card from any list already on the device (Home, Explore), so their page can show the hero at once. */
export function useCachedArtistCard(id: string): ArtistCard | undefined {
  const client = useQueryClient();
  const lists = client.getQueriesData<InfiniteData<ArtistCardPage>>({
    predicate: (query) => query.queryKey[0] === 'directory' && (query.queryKey[1] === 'list' || query.queryKey[1] === 'search'),
  });
  for (const [, data] of lists) {
    const card = data?.pages.flatMap((p) => p.items).find((a) => a.id === id);
    if (card) return card;
  }
  return undefined;
}

/** Starts loading an artist's page as the tile is tapped, so it's often ready by the time the screen slides in. */
export function usePrefetchArtist() {
  const client = useQueryClient();
  return useCallback(
    (id: string) => { void client.prefetchQuery({ queryKey: directoryKeys.artist(id), queryFn: () => directoryApi.getArtist(id) }); },
    [client],
  );
}

/** One date's slots for the services booked together, at their quantities (several services, or more people for
 *  one timed per person, make each slot longer). */
export function useAvailability(artistId: string, date: string, items: readonly AvailabilityItem[]) {
  return useQuery({
    queryKey: directoryKeys.availability(artistId, date, items),
    queryFn: () => directoryApi.getAvailability(artistId, date, items),
    enabled: !!artistId && items.length > 0 && !!date,
    staleTime: 0, // slots go fast: always refetch when the date is shown again
  });
}

const offers = (slots: { start_at: string; available: boolean }[] | undefined, startAt: string) =>
  !!slots?.some((s) => s.start_at === startAt && s.available);

/** The picked start only while that day's slots still offer it (a refetch after a conflict can take it away). */
export function useStillAvailable(artistId: string, items: readonly AvailabilityItem[], startAt: string | null): string | null {
  const slots = useAvailability(artistId, startAt ? istDateKey(startAt) : '', items);
  return startAt && offers(slots.data?.slots, startAt) ? startAt : null;
}

export type SlotFit = 'checking' | 'fits' | 'taken' | 'error';

/** Whether a start already chosen still fits these services (adding one, or more people for one timed per person,
 *  makes the booking longer, so a start that fitted may now run into another booking or past the artist's hours),
 *  re-checked whenever they change. */
export function useSlotFit(artistId: string, items: readonly AvailabilityItem[], startAt: string) {
  const slots = useAvailability(artistId, startAt ? istDateKey(startAt) : '', items);
  const fit: SlotFit = slots.isError ? 'error' : !slots.data ? 'checking' : offers(slots.data.slots, startAt) ? 'fits' : 'taken';
  return { fit, error: slots.error, retry: () => { void slots.refetch(); } };
}
