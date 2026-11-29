"""An artist's schedule: weekly working hours, days off and a display-only travel radius.

A weekday has one or more working blocks (a split day has several). A weekday without saved rows uses the default
hours, so artists who never set hours work every day 08:00-20:00 IST. A day off only stops new bookings; bookings
already made for that date stay."""

import itertools
import uuid
from collections import defaultdict
from collections.abc import Iterable
from datetime import date
from typing import Any

from sqlalchemy.ext.asyncio import AsyncSession

from app.artist.constants import DAY_NAMES, DEFAULT_CLOSE_HOUR, DEFAULT_OPEN_HOUR, WEEKDAYS
from app.artist.models import ArtistProfile, ArtistWorkingHour
from app.artist.repository import ArtistRepository, ScheduleRepository
from app.artist.schemas import HourBlock, ScheduleIn, WorkingHourIn
from app.booking import rules
from app.core.exceptions import NotFoundError, ValidationError
from app.shared.clock import Clock
from app.user.models import User


def _default_day(weekday: int) -> dict[str, Any]:
    return _day(weekday, True, [{"open_hour": DEFAULT_OPEN_HOUR, "close_hour": DEFAULT_CLOSE_HOUR}])


def _day(weekday: int, is_open: bool, blocks: list[dict[str, Any]]) -> dict[str, Any]:
    """One weekday as read back. The legacy open/close keys repeat the first block."""
    return {
        "weekday": weekday,
        "is_open": is_open,
        "open_hour": blocks[0]["open_hour"],
        "close_hour": blocks[0]["close_hour"],
        "blocks": blocks,
    }


def _row_dict(row: ArtistWorkingHour) -> dict[str, Any]:
    return {"weekday": row.weekday, "is_open": row.is_open, "open_hour": row.open_hour, "close_hour": row.close_hour}


def group_by_weekday(hour_rows: Iterable[dict[str, Any]]) -> dict[int, list[dict[str, Any]]]:
    """Saved block rows (`weekday`, `is_open`, `open_hour`, `close_hour`), one list per weekday."""
    grouped: dict[int, list[dict[str, Any]]] = defaultdict(list)
    for row in hour_rows:
        grouped[row["weekday"]].append(row)
    return grouped


def _week(grouped: dict[int, list[dict[str, Any]]]) -> list[dict[str, Any]]:
    days = []
    for weekday in range(WEEKDAYS):
        rows = sorted(grouped.get(weekday, []), key=lambda r: r["open_hour"])
        if not rows:
            days.append(_default_day(weekday))
            continue
        blocks = [{"open_hour": r["open_hour"], "close_hour": r["close_hour"]} for r in rows]
        days.append(_day(weekday, rows[0]["is_open"], blocks))
    return days


async def week(session: AsyncSession, artist_id: uuid.UUID) -> list[dict[str, Any]]:
    """All seven weekdays, Monday first, saved blocks over the defaults."""
    saved = [_row_dict(row) for row in await ScheduleRepository(session).hours(artist_id)]
    return _week(group_by_weekday(saved))


def week_from(hour_rows: list[dict[str, Any]] | None) -> list[dict[str, Any]]:
    """The same week, read from a preloaded JSON list of hour rows instead of a second query."""
    return _week(group_by_weekday(hour_rows or []))


def open_blocks(rows: list[dict[str, Any]]) -> rules.OpenHours:
    """The (open, close) blocks of one weekday from its saved rows, in time order: the default hours with no rows,
    none on a closed weekday."""
    if not rows:
        return [(DEFAULT_OPEN_HOUR, DEFAULT_CLOSE_HOUR)]
    if not rows[0]["is_open"]:
        return []
    return [(r["open_hour"], r["close_hour"]) for r in sorted(rows, key=lambda r: r["open_hour"])]


async def open_hours(session: AsyncSession, artist_id: uuid.UUID, day: date) -> rules.OpenHours:
    """The artist's working blocks on one IST date; empty on a closed weekday or a day off."""
    schedule = ScheduleRepository(session)
    if await schedule.is_day_off(artist_id, day):
        return []
    return open_blocks([_row_dict(r) for r in await schedule.hours_on(artist_id, day.weekday())])


def _span(block: HourBlock) -> str:
    return f"{block.open_hour}:00-{block.close_hour}:00"


def _day_rows(artist_id: uuid.UUID, day: WorkingHourIn) -> list[ArtistWorkingHour]:
    """One row per block. Blocks on one weekday must not overlap; touching ones (9-12, 12-15) are fine."""
    blocks = sorted(day.blocks, key=lambda b: b.open_hour)
    for earlier, later in itertools.pairwise(blocks):
        if later.open_hour < earlier.close_hour:
            raise ValidationError(
                f"{DAY_NAMES[day.weekday]}'s working hours overlap: {_span(earlier)} and {_span(later)}"
            )
    return [
        ArtistWorkingHour(
            artist_id=artist_id,
            weekday=day.weekday,
            is_open=day.is_open,
            open_hour=block.open_hour,
            close_hour=block.close_hour,
        )
        for block in blocks
    ]


class ScheduleService:
    """The signed-in artist's own schedule. Any artist with a profile may edit it, whatever its review status,
    so hours can be set during onboarding and survive reopening an approved profile."""

    def __init__(self, session: AsyncSession, clock: Clock):
        self.session = session
        self.clock = clock
        self.artists = ArtistRepository(session)
        self.schedule = ScheduleRepository(session)

    async def _profile(self, user: User) -> ArtistProfile:
        profile = await self.artists.by_user(user.id)
        if profile is None:
            raise NotFoundError("No artist profile yet")
        return profile

    async def _out(self, profile: ArtistProfile) -> dict[str, Any]:
        today = rules.ist_today(self.clock.now())
        return {
            "hours": await week(self.session, profile.id),
            "days_off": await self.schedule.days_off(profile.id, today),
            "travel_radius_km": profile.travel_radius_km,
        }

    async def get(self, user: User) -> dict[str, Any]:
        return await self._out(await self._profile(user))

    async def save(self, user: User, body: ScheduleIn) -> dict[str, Any]:
        profile = await self._profile(user)
        rows = [row for day in body.hours for row in _day_rows(profile.id, day)]
        await self.schedule.replace_hours(profile.id, rows)
        profile.travel_radius_km = body.travel_radius_km
        await self.session.flush()
        return await self._out(profile)

    async def add_day_off(self, user: User, day: date) -> dict[str, Any]:
        """Today (IST) up to the booking horizon. Idempotent."""
        profile = await self._profile(user)
        rules.check_bookable_day(day, self.clock.now())
        await self.schedule.add_day_off(profile.id, day)
        return await self._out(profile)

    async def remove_day_off(self, user: User, day: date) -> dict[str, Any]:
        """Idempotent: removing a day that isn't off changes nothing."""
        profile = await self._profile(user)
        await self.schedule.remove_day_off(profile.id, day)
        return await self._out(profile)
