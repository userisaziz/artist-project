"""Booking and enquiry lifecycle run by the maintenance job: requests and enquiries that lapse are expired and both
sides told, confirmed bookings get a reminder the day before, and bookings left open after they ended are
completed so the customer can review. Every step is safe to repeat: each notice goes out once."""

from datetime import datetime, timedelta

import pytest_asyncio

from app.shared.clock import SYSTEM_CLOCK, FixedClock
from scripts import maintenance
from tests.support.booking import book, setup
from tests.support.catalog import seed_categories
from tests.support.directory import ist_day, slot

INBOX = "/api/v1/notifications"
NOTHING = {"bookings_expired": 0, "enquiries_expired": 0, "booking_reminders": 0, "bookings_completed": 0}


@pytest_asyncio.fixture(autouse=True)
async def categories_seeded(engine):
    await seed_categories(engine)


def handled(**counts: int) -> dict[str, int]:
    return {**NOTHING, **counts}


async def kinds(client, headers) -> list[str]:
    return [n["kind"] for n in (await client.get(INBOX, headers=headers)).json()["items"]]


async def confirmed(client, customer: dict, artist: dict, start: str) -> dict:
    b = (await book(client, customer, artist, start)).json()
    accepted = await client.post(f"/api/v1/artists/me/bookings/{b['id']}/accept", headers=artist["headers"])
    assert accepted.status_code == 200, accepted.text
    return accepted.json()


async def test_unanswered_requests_expire_and_both_sides_hear_it_once(client, engine, travel):
    _, artist, customer = await setup(client, engine)
    first = (await book(client, customer, artist, slot(5, 11))).json()
    second = (await book(client, customer, artist, slot(6, 11))).json()
    later = datetime.fromisoformat(first["expires_at"]) + timedelta(minutes=1)
    travel(later)  # a read expires the second one first, silently
    lazily = (await client.get(f"/api/v1/bookings/{second['id']}", headers=customer)).json()
    assert lazily["status"] == "expired"

    assert await maintenance.run_lifecycle(FixedClock(later)) == handled(bookings_expired=2)
    assert await maintenance.run_lifecycle(FixedClock(later)) == NOTHING

    assert (await client.get(f"/api/v1/bookings/{first['id']}", headers=customer)).json()["status"] == "expired"
    assert (await kinds(client, customer)).count("booking_expired") == 2
    assert (await kinds(client, artist["headers"])).count("booking_expired") == 2


async def test_a_confirmed_booking_gets_one_reminder_the_day_before(client, engine):
    _, artist, customer = await setup(client, engine)
    b = await confirmed(client, customer, artist, slot(5, 11))
    start = datetime.fromisoformat(b["start_at"])

    assert await maintenance.run_lifecycle(FixedClock(start - timedelta(hours=25))) == NOTHING
    assert await maintenance.run_lifecycle(FixedClock(start - timedelta(hours=23))) == handled(booking_reminders=1)
    assert await maintenance.run_lifecycle(FixedClock(start - timedelta(hours=2))) == NOTHING

    assert (await kinds(client, customer)).count("booking_reminder") == 1
    assert (await kinds(client, artist["headers"])).count("booking_reminder") == 1


async def test_a_moved_booking_is_reminded_again_for_its_new_time(client, engine):
    _, artist, customer = await setup(client, engine)
    b = await confirmed(client, customer, artist, slot(5, 11))
    start = datetime.fromisoformat(b["start_at"])
    assert await maintenance.run_lifecycle(FixedClock(start - timedelta(hours=23))) == handled(booking_reminders=1)

    asked = await client.post(
        f"/api/v1/bookings/{b['id']}/reschedule", headers=customer, json={"start_at": slot(6, 11)}
    )
    assert asked.status_code == 200, asked.text
    moved = await client.post(f"/api/v1/artists/me/bookings/{b['id']}/reschedule/accept", headers=artist["headers"])
    assert moved.status_code == 200, moved.text

    new_start = datetime.fromisoformat(moved.json()["start_at"])
    assert await maintenance.run_lifecycle(FixedClock(new_start - timedelta(hours=23))) == handled(booking_reminders=1)
    assert (await kinds(client, customer)).count("booking_reminder") == 2


async def test_bookings_left_open_after_they_end_are_completed_and_reviews_open(client, engine, travel):
    _, artist, customer = await setup(client, engine)
    b = await confirmed(client, customer, artist, slot(5, 11))
    end = datetime.fromisoformat(b["end_at"])

    assert await maintenance.run_lifecycle(FixedClock(end + timedelta(hours=11))) == NOTHING
    done_at = end + timedelta(hours=13)
    assert await maintenance.run_lifecycle(FixedClock(done_at)) == handled(bookings_completed=1)
    assert await maintenance.run_lifecycle(FixedClock(done_at)) == NOTHING

    travel(done_at)
    mine = (await client.get(f"/api/v1/bookings/{b['id']}", headers=customer)).json()
    assert (mine["status"], mine["can_review"]) == ("completed", True)
    assert datetime.fromisoformat(mine["completed_at"]) == done_at
    assert "booking_completed" in await kinds(client, customer)
    assert "booking_completed" not in await kinds(client, artist["headers"])
    earnings = (await client.get("/api/v1/artists/me/earnings", headers=artist["headers"])).json()
    assert sum(m["bookings"] for m in earnings["months"]) == 1


async def test_lapsed_enquiries_expire_and_both_sides_hear_it_once(client, engine):
    _, artist, customer = await setup(client, engine)
    sent = await client.post(
        "/api/v1/enquiries",
        headers=customer,
        json={
            "artist_id": artist["id"],
            "event_date": str(ist_day(3)),
            "details": "Mehendi for a sangeet, eight guests",
        },
    )
    assert sent.status_code == 201, sent.text

    assert await maintenance.run_lifecycle(FixedClock(SYSTEM_CLOCK.now())) == NOTHING
    after_event = FixedClock(SYSTEM_CLOCK.now() + timedelta(days=5))
    assert await maintenance.run_lifecycle(after_event) == handled(enquiries_expired=1)
    assert await maintenance.run_lifecycle(after_event) == NOTHING

    assert (await kinds(client, customer)).count("enquiry_expired") == 1
    assert (await kinds(client, artist["headers"])).count("enquiry_expired") == 1
