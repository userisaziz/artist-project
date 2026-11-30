"""The public artist directory: approved artists only, their approved services, and free slots."""

import uuid
from dataclasses import replace
from datetime import date, datetime, timedelta

from sqlalchemy import Row
from sqlalchemy.ext.asyncio import AsyncSession

from app.artist import schedule_service as artist_schedule
from app.artist.models import ArtistProfile, ArtistServiceItem
from app.artist.utils import addons_out
from app.booking import availability as booking_availability
from app.booking import rules as booking_rules
from app.booking.config import get_booking_settings
from app.catalog import fields as catalog_fields
from app.chat.constants import REPLY_TIME_MIN_REPLIES
from app.core.exceptions import NotFoundError, ValidationError
from app.directory.constants import (
    AVAILABLE_ON_SCAN_LIMIT,
    CARD_PHOTOS,
    NEARBY_MIN_RESULTS,
    NEARBY_RADII_KM,
    NEXT_FREE_LOOKAHEAD_DAYS,
)
from app.directory.repository import DirectoryRepository
from app.directory.utils import SearchFilters, decode_near_cursor, encode_near_cursor
from app.review.service import ratings_for
from app.shared.clock import Clock
from app.shared.cursor import decode_offset_cursor, encode_offset_cursor
from app.shared.enums import ArtistServiceStatus
from app.shared.pagination import split_page
from app.upload.service import ImageStorage


def _bookable(services: list[ArtistServiceItem]) -> list[ArtistServiceItem]:
    return [s for s in services if s.status == ArtistServiceStatus.approved]


def _from_price(services: list[ArtistServiceItem]) -> int | None:
    """The cheapest approved service, in paise; None when the artist offers none."""
    prices = [s.price_paise for s in _bookable(services)]
    return min(prices) if prices else None


class DirectoryService:
    def __init__(self, session: AsyncSession, storage: ImageStorage, clock: Clock):
        self.session = session
        self.artists = DirectoryRepository(session)
        self.storage = storage
        self.clock = clock

    def _card_fields(
        self,
        profile: ArtistProfile,
        rating: float | None,
        review_count: int,
        from_price_paise: int | None,
        distance_km: float | None = None,
        free_on: date | None = None,
    ) -> dict:
        cover = profile.photos[0].storage_key if profile.photos else None
        return {
            "rating": rating,
            "review_count": review_count,
            "id": profile.id,
            "business_name": profile.business_name,
            "city": profile.city,
            "locality": profile.locality,
            "photo_url": self.storage.url(profile.photo_key, "card") if profile.photo_key else None,
            "cover_url": self.storage.url(cover, "card") if cover else None,
            "categories": [{"id": c.id, "name": c.name} for c in profile.categories],
            "from_price_paise": from_price_paise,
            "photo_urls": [self.storage.url(p.storage_key, "card") for p in profile.photos[:CARD_PHOTOS]],
            "distance_km": round(distance_km, 1) if distance_km is not None else None,
            "free_on": free_on,
            # Approval alone isn't verification: only an ID on file earns the badge.
            "id_verified": profile.has_kyc,
        }

    async def cards(self, artist_ids: list[uuid.UUID]) -> list[dict]:
        """Directory cards of whichever of `artist_ids` are approved, in no particular order."""
        if not artist_ids:
            return []
        profiles = await self.artists.approved_many(artist_ids)
        ratings = await ratings_for(self.session, [p.id for p in profiles])
        cards = []
        for p in profiles:
            rating, review_count = ratings.get(p.id, (None, 0))
            cards.append(self._card_fields(p, rating, review_count, _from_price(p.services)))
        return cards

    async def search(self, filters: SearchFilters, limit: int, cursor: str | None) -> dict:
        """One page of Explore results with its total and, near a point, the radius applied. The first page of a
        search near a point picks the radius (the client's, else the auto-widened one); its cursor carries that
        radius so every later page keeps it."""
        if filters.near is None:
            items, next_cursor, total = await self.browse(filters, limit, cursor)
            return {"items": items, "next_cursor": next_cursor, "total": total, "radius_km": None}
        carried = decode_near_cursor(cursor) if cursor else None
        if carried is not None:
            radius, cursor = carried
        elif filters.radius_km is not None:
            radius = filters.radius_km
        else:
            radius = await self._widened_radius(filters)
        filters = replace(filters, radius_km=radius)
        items, next_cursor, total = await self.browse(filters, limit, cursor)
        return {
            "items": items,
            "next_cursor": encode_near_cursor(radius, next_cursor) if next_cursor else None,
            "total": total,
            "radius_km": radius,
        }

    async def _widened_radius(self, filters: SearchFilters) -> float | None:
        """The smallest of NEARBY_RADII_KM with at least NEARBY_MIN_RESULTS matches; None (no limit) if none has."""
        counts = await self.artists.count_within(filters, NEARBY_RADII_KM)
        return next((r for r, n in zip(NEARBY_RADII_KM, counts, strict=True) if n >= NEARBY_MIN_RESULTS), None)

    async def browse(
        self, filters: SearchFilters, limit: int, cursor: str | None
    ) -> tuple[list[dict], str | None, int | None]:
        """Explore results with the page's cursor and total. The default order (most recently approved) pages by
        (approved-at, id); every other order, and a free-date search, pages by position. The total rides the page
        query as a column; a free-date search doesn't count, and an empty page past a cursor is counted directly."""
        free_on: date | None = None
        if filters.uses_keyset:
            rows = await self.artists.approved_page(filters, limit, cursor)
            found, next_cursor = split_page(rows, limit, lambda r: (r[1], r[0].id))
        elif filters.available_on is None:
            offset = decode_offset_cursor(cursor) if cursor else 0
            rows = await self.artists.sorted_page(filters, offset, limit + 1)
            found, next_cursor = rows[:limit], encode_offset_cursor(offset + limit) if len(rows) > limit else None
        else:
            found, next_cursor, free_on = await self._free_on(filters, filters.available_on, limit, cursor)
        items = [
            self._card_fields(profile, rating, reviews, price, distance, free_on)
            for profile, _, distance, price, rating, reviews, _matched in found
        ]
        if filters.available_on is not None:
            return items, next_cursor, None
        if found:
            total: int = found[0][-1]
        else:  # a page past the end carries no row to read the count from: ask for it directly
            total = await self.total(filters)
        return items, next_cursor, total

    async def total(self, filters: SearchFilters) -> int:
        """How many artists match — only for the rare cursor-past-the-end page; normally the count rides the page."""
        return await self.artists.count(filters)

    async def _free_on(
        self, filters: SearchFilters, day: date, limit: int, cursor: str | None
    ) -> tuple[list[Row], str | None, date]:
        """Walks the sorted matches, keeping artists with an open slot on `day` for their shortest service.
        Scans at most AVAILABLE_ON_SCAN_LIMIT artists per page; the cursor is the next position to check."""
        offset = decode_offset_cursor(cursor) if cursor else 0
        rows = await self.artists.sorted_page(filters, offset, AVAILABLE_ON_SCAN_LIMIT, load_services=True)
        found: list[Row] = []
        scanned = 0
        for row in rows:
            if len(found) == limit:
                break
            scanned += 1
            if await self._has_open_slot(row[0], day):
                found.append(row)
        more = scanned < len(rows) or len(rows) == AVAILABLE_ON_SCAN_LIMIT
        return found, encode_offset_cursor(offset + scanned) if more else None, day

    async def _has_open_slot(self, profile: ArtistProfile, day: date) -> bool:
        services = _bookable(profile.services)
        if not services:
            return False
        shortest = min(s.booked_minutes(s.min_quantity) for s in services)
        grid = await booking_availability.day_slots(self.session, profile.id, day, shortest, self.clock.now())
        return any(slot["available"] for slot in grid["slots"])

    async def detail(self, artist_id: uuid.UUID) -> dict:
        """The whole artist detail page in one round trip: detail_row carries the profile with every stat and
        the calendar as columns, and the next-free search below is pure Python over them."""
        now = self.clock.now()
        today = booking_rules.ist_today(now)
        days = min(NEXT_FREE_LOOKAHEAD_DAYS, get_booking_settings().booking_horizon_days + 1)
        row = await self.artists.detail_row(artist_id, today=today, until=today + timedelta(days=days - 1), now=now)
        if row is None:
            raise NotFoundError("Artist not found")
        profile = row.profile
        services = _bookable(profile.services)
        # Each service points at a subcategory (or, for older rows, straight at a top-level category);
        # the refs column holds those categories and their parents, keyed by id.
        refs = {int(key): value for key, value in (row.category_refs or {}).items()}
        per_service = {uuid.UUID(key): value for key, value in (row.per_service or {}).items()}

        def pair(category_id: int) -> tuple[dict | None, dict | None]:
            cat = refs.get(category_id)
            if cat is None:
                return None, None
            if cat["parent_id"] is None:
                return {"id": category_id, "name": cat["name"]}, None
            parent = refs[cat["parent_id"]]
            return {"id": cat["parent_id"], "name": parent["name"]}, {"id": category_id, "name": cat["name"]}

        return {
            **self._card_fields(profile, row.rating, row.review_count, _from_price(profile.services)),
            "bio": profile.bio,
            "photos": [
                {
                    "id": p.id,
                    "url": self.storage.url(p.storage_key, "full"),
                    "thumb_url": self.storage.url(p.storage_key, "thumb"),
                }
                for p in profile.photos
            ],
            "services": [
                {
                    "id": s.id,
                    "name": s.display_name,
                    "description": s.description,
                    "price_paise": s.price_paise,
                    "duration_minutes": s.duration_minutes,
                    "category": pair(s.category_id)[0],
                    "subcategory": pair(s.category_id)[1],
                    "booking_count": per_service.get(s.id, 0),
                    "photo_url": self.storage.url(s.photo_key, "card") if s.photo_key else None,
                    "included_items": list(s.included_items),
                    "addons": addons_out(s),
                    "pricing_unit": s.pricing_unit,
                    "quantity_unit": s.quantity_unit,
                    "min_quantity": s.min_quantity,
                    "duration_per_unit": s.duration_per_unit,
                    **self._rules_fields(s, refs),
                }
                for s in services
            ],
            "member_since": profile.reviewed_at,
            "completed_bookings": row.completed,
            "travel_radius_km": profile.travel_radius_km,
            "experience_years": profile.experience_years,
            "languages": list(profile.languages),
            "hours": artist_schedule.week_from(row.hours),
            "next_free_date": self._next_free_date(services, row.hours, row.days_off, row.busy, today, days, now),
            "reply_minutes": self._reply_minutes(row.reply),
        }

    @staticmethod
    def _rules_fields(service: ArtistServiceItem, refs: dict[int, dict]) -> dict:
        """A service's fulfilment, its labelled listing details and the questions a customer answers."""
        own = refs.get(service.category_id)
        parent = refs.get(own["parent_id"]) if own and own["parent_id"] is not None else None
        rules = catalog_fields.combine(own, parent)
        listing = rules.scoped(catalog_fields.FieldScope.listing)
        # Only keys the schema still has: a field the admin removed simply stops showing.
        known = {k: v for k, v in service.attributes.items() if any(f.key == k for f in listing)}
        return {
            "fulfilment": rules.fulfilment,
            "details": catalog_fields.answer_snapshot(listing, known),
            "booking_fields": rules.scoped(catalog_fields.FieldScope.booking),
        }

    @staticmethod
    def _next_free_date(
        services: list[ArtistServiceItem],
        hour_rows: list[dict] | None,
        days_off: list[str] | None,
        busy: list[list[str]] | None,
        today: date,
        days: int,
        now: datetime,
    ) -> date | None:
        """The first IST day, from today, with an open slot for the artist's shortest bookable service —
        the same grid day_slots would answer with, computed from the row's calendar instead of the database."""
        if not services:
            return None
        shortest = min(s.booked_minutes(s.min_quantity) for s in services)
        saved = artist_schedule.group_by_weekday(hour_rows or [])
        off = {date.fromisoformat(day) for day in days_off or []}
        held = [(datetime.fromisoformat(start), datetime.fromisoformat(end)) for start, end in busy or []]
        for offset in range(days):
            day = today + timedelta(days=offset)
            grid = booking_availability.slot_grid(
                day, booking_availability.open_hours_from(day, saved, off), shortest, now, held
            )
            if any(slot["available"] for slot in grid):
                return day
        return None

    @staticmethod
    def _reply_minutes(reply: list | None) -> int | None:
        """The artist's median reply time in whole minutes; None until they've replied often enough to tell."""
        median, replies = reply if reply else (None, 0)
        if median is None or replies < REPLY_TIME_MIN_REPLIES:
            return None
        return round(median)

    async def availability(self, profile: ArtistProfile, day: date, services: list[tuple[uuid.UUID, int]]) -> dict:
        """Slots long enough for all these services back to back, in these quantities, as one booking of them
        would take."""
        ids = [i for i, _ in services]
        if len(set(ids)) != len(ids):
            raise ValidationError("Pick each service once")
        bookable = {s.id: s for s in _bookable(profile.services)}
        if any(i not in bookable for i in ids):
            raise NotFoundError("Service not found")
        duration = sum(bookable[i].booked_minutes(quantity) for i, quantity in services)
        return await booking_availability.day_slots(self.session, profile.id, day, duration, self.clock.now())
