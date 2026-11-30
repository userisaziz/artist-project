"""Time per unit: a per-unit service can take its duration once per unit booked (`duration_per_unit`), so five
guests at 30 minutes each hold the artist for 150 minutes. On by default for people and hours, off for anything else,
never for a package; bookings, the slot grid and moves all use the scaled time."""

import asyncio
from datetime import datetime, timedelta

import pytest_asyncio
from alembic.command import downgrade, upgrade
from alembic.config import Config
from sqlalchemy import text

from tests.conftest import TEST_DATABASE_URL
from tests.support.booking import setup
from tests.support.catalog import seed_categories
from tests.support.directory import IST, ist_day, slot

BOOKINGS = "/api/v1/bookings"
ADDRESS = "12 1st Block, Koramangala"
CUSTOM = "/api/v1/artists/me/custom-services"


@pytest_asyncio.fixture(autouse=True)
async def categories_seeded(engine):
    await seed_categories(engine)


async def patch_service(client, artist: dict, **body) -> dict:
    """PATCH the artist's listed service as the (approved) artist; returns the service as their profile shows it."""
    url = f"/api/v1/artists/me/services/{artist['service_id']}"
    response = await client.patch(url, headers=artist["headers"], json=body)
    assert response.status_code == 200, response.text
    return next(s for s in response.json()["services"] if s["id"] == artist["service_id"])


async def per_person(client, artist: dict, minutes: int) -> None:
    await patch_service(
        client, artist, pricing_unit="per_unit", quantity_unit="person", price_paise=50000, duration_minutes=minutes
    )


def book(client, customer: dict, artist: dict, items: list[dict], start: str):
    body = {"artist_id": artist["id"], "start_at": start, "address": ADDRESS, "items": items}
    return client.post(BOOKINGS, headers=customer, json=body)


def availability(client, artist: dict, query: str, days: int = 5):
    return client.get(f"/api/v1/artists/{artist['id']}/availability?date={ist_day(days)}&{query}")


async def free_hours(client, artist: dict, query: str) -> list[int]:
    response = await availability(client, artist, query)
    assert response.status_code == 200, response.text
    return [
        datetime.fromisoformat(s["start_at"]).astimezone(IST).hour for s in response.json()["slots"] if s["available"]
    ]


# --- the flag on services -------------------------------------------------------------------------


async def test_the_flag_defaults_by_unit_and_an_explicit_value_wins(client, engine):
    admin, artist, _ = await setup(client, engine)
    assert artist["service"]["duration_per_unit"] is False  # a package

    people = await patch_service(client, artist, pricing_unit="per_unit", quantity_unit="person")
    assert people["duration_per_unit"] is True
    pieces = await patch_service(client, artist, quantity_unit="piece")
    assert pieces["duration_per_unit"] is False
    hours = await patch_service(client, artist, quantity_unit="hour")
    assert hours["duration_per_unit"] is True
    explicit = await patch_service(client, artist, quantity_unit="person", duration_per_unit=False)
    assert explicit["duration_per_unit"] is False
    kept = await patch_service(client, artist, min_quantity=2)  # an unrelated pricing change keeps the choice
    assert kept["duration_per_unit"] is False
    # The approved artist's PATCH is live: the storefront and the admin see it at once, no new review.
    turned_on = await patch_service(client, artist, duration_per_unit=True)
    assert (turned_on["duration_per_unit"], turned_on["status"]) == (True, "approved")
    public = (await client.get(f"/api/v1/artists/{artist['id']}")).json()["services"][0]
    assert public["duration_per_unit"] is True
    detail = (await client.get(f"/api/v1/admin/artists/{artist['id']}", headers=admin)).json()
    assert detail["services"][0]["duration_per_unit"] is True

    package = await patch_service(client, artist, pricing_unit="package", duration_per_unit=True)
    assert (package["pricing_unit"], package["duration_per_unit"]) == ("package", False)


async def test_custom_services_carry_the_flag_too(client, engine):
    admin, artist, _ = await setup(client, engine)
    sub = artist["service"]["subcategory_id"]
    base = {"subcategory_id": sub, "price_paise": 40000, "duration_minutes": 30, "pricing_unit": "per_unit"}
    guests = await client.post(
        CUSTOM, headers=artist["headers"], json={**base, "name": "Guest hands", "quantity_unit": "person"}
    )
    assert guests.status_code == 201, guests.text
    cones = await client.post(
        CUSTOM, headers=artist["headers"], json={**base, "name": "Cone pack", "quantity_unit": "box"}
    )
    assert cones.status_code == 201, cones.text
    by_name = {s["name"]: s for s in cones.json()["services"]}
    assert (by_name["Guest hands"]["duration_per_unit"], by_name["Cone pack"]["duration_per_unit"]) == (True, False)

    edited = await client.patch(
        f"{CUSTOM}/{by_name['Cone pack']['id']}", headers=artist["headers"], json={"duration_per_unit": True}
    )
    assert edited.status_code == 200, edited.text
    queue = (await client.get("/api/v1/admin/custom-services", headers=admin)).json()["items"]
    assert {i["name"]: i["duration_per_unit"] for i in queue} == {"Guest hands": True, "Cone pack": True}


# --- bookings, slots and moves use the scaled time ------------------------------------------------


async def test_a_booking_takes_each_items_scaled_duration(client, engine):
    _, artist, customer = await setup(client, engine)
    await per_person(client, artist, 30)
    made = await book(client, customer, artist, [{"service_id": artist["service_id"], "quantity": 4}], slot(5, 11))
    assert made.status_code == 201, made.text
    b = made.json()
    assert (b["items"][0]["duration_minutes"], b["duration_minutes"]) == (120, 120)
    assert datetime.fromisoformat(b["end_at"]) == datetime.fromisoformat(slot(5, 13))

    await patch_service(client, artist, duration_per_unit=False)
    once = await book(client, customer, artist, [{"service_id": artist["service_id"], "quantity": 4}], slot(6, 11))
    assert once.status_code == 201, once.text
    assert (once.json()["items"][0]["duration_minutes"], once.json()["duration_minutes"]) == (30, 30)


async def test_more_guests_need_a_longer_free_window(client, engine):
    _, artist, customer = await setup(client, engine)
    await per_person(client, artist, 60)
    service = f"service_id={artist['service_id']}"
    # Default hours 08:00-20:00, with one guest booked 14:00-15:00.
    taken = await book(client, customer, artist, [{"service_id": artist["service_id"], "quantity": 1}], slot(5, 14))
    assert taken.status_code == 201, taken.text

    assert await free_hours(client, artist, service) == [8, 9, 10, 11, 12, 13, 15, 16, 17, 18, 19]
    assert await free_hours(client, artist, f"{service}&quantity=1") == [8, 9, 10, 11, 12, 13, 15, 16, 17, 18, 19]
    assert await free_hours(client, artist, f"{service}&quantity=5") == [8, 9, 15]

    late = await book(client, customer, artist, [{"service_id": artist["service_id"], "quantity": 5}], slot(5, 10))
    assert (late.status_code, late.json()["message"]) == (409, "That time was just taken. Pick another slot.")


async def test_quantities_line_up_with_the_services(client, engine):
    _, artist, _ = await setup(client, engine)
    service = f"service_id={artist['service_id']}"
    for query in (f"{service}&quantity=2&quantity=3", f"{service}&quantity=0", f"{service}&quantity=1001"):
        response = await availability(client, artist, query)
        assert response.status_code == 422, query
    assert (await availability(client, artist, f"{service}&quantity=1000")).status_code == 200


async def test_a_move_needs_room_for_every_guest(client, engine):
    _, artist, customer = await setup(client, engine)
    await per_person(client, artist, 60)
    b = (
        await book(client, customer, artist, [{"service_id": artist["service_id"], "quantity": 4}], slot(5, 11))
    ).json()
    accepted = await client.post(f"/api/v1/artists/me/bookings/{b['id']}/accept", headers=artist["headers"])
    assert accepted.status_code == 200, accepted.text
    url = f"{BOOKINGS}/{b['id']}/reschedule"

    too_late = await client.post(url, headers=customer, json={"start_at": slot(6, 17)})  # one guest alone would fit
    assert (too_late.status_code, too_late.json()["message"]) == (422, "Pick one of the offered times")
    moved = await client.post(url, headers=customer, json={"start_at": slot(6, 16)})
    assert moved.status_code == 200, moved.text
    pending = moved.json()["reschedule"]
    assert datetime.fromisoformat(pending["end_at"]) - datetime.fromisoformat(pending["start_at"]) == timedelta(hours=4)


# --- migration ------------------------------------------------------------------------------------


async def test_the_migration_turns_it_on_for_people_and_hours(client, engine):
    """Downgrading drops the column; upgrading backfills it from each row's pricing."""
    _, artist, _ = await setup(client, engine)
    cfg = Config("alembic.ini")
    cfg.set_main_option("sqlalchemy.url", TEST_DATABASE_URL)
    await engine.dispose()
    await asyncio.to_thread(downgrade, cfg, "9c4e2b7d1a53")
    await engine.dispose()
    legacy = [("Guests", "per_unit", "person"), ("Hours", "per_unit", "hour"), ("Boxes", "per_unit", "box")]
    async with engine.begin() as conn:
        for name, pricing, unit in [*legacy, ("Whole", "package", None)]:
            await conn.execute(
                text(
                    "INSERT INTO artist_service_item (artist_id, category_id, name, price_paise, duration_minutes, "
                    "sort_order, pricing_unit, quantity_unit) SELECT artist_id, category_id, :n, 1000, 30, 9, :p, :u "
                    "FROM artist_service_item WHERE id = :s"
                ),
                {"n": name, "p": pricing, "u": unit, "s": artist["service_id"]},
            )
    await engine.dispose()
    await asyncio.to_thread(upgrade, cfg, "head")
    await engine.dispose()

    async with engine.connect() as conn:
        rows = (await conn.execute(text("SELECT name, duration_per_unit FROM artist_service_item"))).all()
    assert dict(rows) == {None: False, "Guests": True, "Hours": True, "Boxes": False, "Whole": False}
