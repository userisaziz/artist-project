"""Multi-service bookings: one booking holds 1..8 of one artist's services (items), each with its own quantity,
add-ons and answers, at one time for their total duration, with one price breakdown over all of them."""

import asyncio
import uuid
from datetime import datetime, timedelta

import pytest_asyncio
from alembic.command import downgrade, upgrade
from alembic.config import Config
from sqlalchemy import text

from app.booking import rules
from tests.conftest import TEST_DATABASE_URL
from tests.support.artist import approved_artist
from tests.support.booking import setup
from tests.support.catalog import seed_categories
from tests.support.directory import IST, ist_day, slot

BOOKINGS = "/api/v1/bookings"
ADDRESS = "12 1st Block, Koramangala"
NAME_FIELD = {"key": "bride_name", "label": "Bride's name", "scope": "booking", "type": "text", "required": True}


@pytest_asyncio.fixture(autouse=True)
async def categories_seeded(engine):
    await seed_categories(engine)


def same(a: str, b: str) -> bool:
    return datetime.fromisoformat(a) == datetime.fromisoformat(b)


async def subcategory(client, slug: str) -> tuple[int, int]:
    """(parent id, subcategory id) of a seeded subcategory."""
    tree = (await client.get("/api/v1/categories")).json()
    parent = next(c for c in tree if any(s["slug"] == slug for s in c["subcategories"]))
    return parent["id"], next(s["id"] for s in parent["subcategories"] if s["slug"] == slug)


async def add_service(engine, artist: dict, name: str, price: int, minutes: int, category_id: int | None = None) -> str:
    """An approved custom service for the artist, filed with their first service unless `category_id` says."""
    async with engine.begin() as conn:
        return str(
            (
                await conn.execute(
                    text(
                        "INSERT INTO artist_service_item (artist_id, category_id, name, price_paise, duration_minutes, "
                        "sort_order, status) SELECT artist_id, COALESCE(:c, category_id), :n, :p, :m, 9, 'approved' "
                        "FROM artist_service_item WHERE id = :s RETURNING id"
                    ),
                    {"c": category_id, "n": name, "p": price, "m": minutes, "s": artist["service_id"]},
                )
            ).scalar_one()
        )


async def add_addon(engine, service_id: str, name: str, price: int, per_person: bool) -> str:
    async with engine.begin() as conn:
        return str(
            (
                await conn.execute(
                    text(
                        "INSERT INTO artist_service_addon (service_id, name, price_paise, per_person, sort_order) "
                        "VALUES (:s, :n, :p, :pp, 0) RETURNING id"
                    ),
                    {"s": service_id, "n": name, "p": price, "pp": per_person},
                )
            ).scalar_one()
        )


def book_items(client, customer: dict, artist: dict, items: list[dict], start: str | None = None, **extra):
    body = {"artist_id": artist["id"], "start_at": start or slot(5, 11), "address": ADDRESS, "items": items, **extra}
    return client.post(BOOKINGS, headers=customer, json=body)


async def free_hours(client, artist: dict, service_ids: list[str], days: int = 5) -> list[int]:
    query = "&".join(f"service_id={s}" for s in service_ids)
    response = await client.get(f"/api/v1/artists/{artist['id']}/availability?date={ist_day(days)}&{query}")
    assert response.status_code == 200, response.text
    return [
        datetime.fromisoformat(s["start_at"]).astimezone(IST).hour for s in response.json()["slots"] if s["available"]
    ]


# --- create ---------------------------------------------------------------------------------------


async def test_several_services_are_one_booking_priced_and_timed_together(client, engine):
    admin, artist, customer = await setup(client, engine)
    arms = await add_service(engine, artist, "Bridal Full Arms", 300000, 120)
    feet = await add_service(engine, artist, "Feet", 100000, 60)
    glitter = await add_addon(engine, arms, "Glitter", 5000, True)

    made = await book_items(
        client,
        customer,
        artist,
        [
            {"service_id": artist["service_id"]},
            {"service_id": arms, "addons": [{"addon_id": glitter, "guests": 3}]},
            {"service_id": feet},
        ],
    )
    assert made.status_code == 201, made.text
    b = made.json()
    assert [(i["service_id"], i["service_name"], i["duration_minutes"]) for i in b["items"]] == [
        (artist["service_id"], "Bridal Classic", 180),
        (arms, "Bridal Full Arms", 120),
        (feet, "Feet", 60),
    ]
    assert [(i["unit_price_paise"], i["quantity"], i["line_paise"]) for i in b["items"]] == [
        (550000, 1, 550000),
        (300000, 1, 315000),
        (100000, 1, 100000),
    ]
    glitter_line = {"name": "Glitter", "unit_price_paise": 5000, "per_person": True, "guests": 3, "line_paise": 15000}
    assert [i["addons"] for i in b["items"]] == [[], [glitter_line], []]
    assert all(i["id"] and i["answers"] == [] for i in b["items"])

    # One booking: total duration, one price breakdown over every item.
    assert b["duration_minutes"] == 360
    assert same(b["end_at"], slot(5, 17))
    price = rules.price(965000)
    assert (b["subtotal_paise"], b["platform_fee_paise"], b["total_paise"], b["deposit_paise"]) == (
        price.subtotal_paise,
        price.platform_fee_paise,
        price.total_paise,
        price.deposit_paise,
    )
    # Single-service readers see the first item, a summary name and every add-on.
    assert (b["service_id"], b["service_name"], b["quantity"]) == (artist["service_id"], "Bridal Classic + 2 more", 1)
    assert b["addons"] == [glitter_line]

    for headers, url in (
        (artist["headers"], f"/api/v1/artists/me/bookings/{b['id']}"),
        (admin, f"/api/v1/admin/bookings/{b['id']}"),
        (customer, f"{BOOKINGS}/{b['id']}"),
    ):
        shown = (await client.get(url, headers=headers)).json()
        assert shown["items"] == b["items"]
    artist_view = (await client.get(f"/api/v1/artists/me/bookings/{b['id']}", headers=artist["headers"])).json()
    assert artist_view["commission_paise"] == price.commission_paise
    listed = (await client.get(f"{BOOKINGS}?scope=upcoming", headers=customer)).json()["items"]
    assert [len(x["items"]) for x in listed] == [3]


async def test_the_single_service_body_still_books_one_item(client, engine):
    _, artist, customer = await setup(client, engine)
    made = await client.post(
        BOOKINGS,
        headers=customer,
        json={"artist_id": artist["id"], "service_id": artist["service_id"], "start_at": slot(), "address": ADDRESS},
    )
    assert made.status_code == 201, made.text
    b = made.json()
    assert b["service_name"] == "Bridal Classic"
    assert [(i["service_id"], i["service_name"], i["line_paise"]) for i in b["items"]] == [
        (artist["service_id"], "Bridal Classic", 550000)
    ]


async def test_the_body_takes_items_or_a_service_never_both_or_neither(client, engine):
    _, artist, customer = await setup(client, engine)
    arms = await add_service(engine, artist, "Bridal Full Arms", 300000, 120)
    one = [{"service_id": artist["service_id"]}]
    for response in (
        await book_items(client, customer, artist, one, service_id=artist["service_id"]),  # both
        await book_items(client, customer, artist, one, quantity=2),  # a top-level detail next to items
        await client.post(
            BOOKINGS, headers=customer, json={"artist_id": artist["id"], "start_at": slot(), "address": ADDRESS}
        ),  # neither
        await book_items(client, customer, artist, []),
        await book_items(client, customer, artist, [{"service_id": arms}, {"service_id": arms}]),  # twice
        await book_items(client, customer, artist, [{"service_id": str(uuid.uuid4())} for _ in range(9)]),
    ):
        assert response.status_code == 422, response.text
    twice = await book_items(client, customer, artist, [{"service_id": arms}, {"service_id": arms}])
    assert twice.json()["message"].endswith("Pick each service once")


async def test_every_item_is_checked_like_a_single_service_booking(client, engine):
    admin, artist, customer = await setup(client, engine)
    arms = await add_service(engine, artist, "Bridal Full Arms", 300000, 120)
    noor = await approved_artist(client, engine, "+919845091002", admin, name="Henna by Noor")
    makeup_parent, party = await subcategory(client, "makeup-party")
    quoted = await add_service(engine, artist, "Party look", 200000, 60, category_id=party)
    await client.patch(f"/api/v1/admin/categories/{makeup_parent}", headers=admin, json={"fulfilment": "made_to_order"})
    classic_addon = await add_addon(engine, artist["service_id"], "Organic henna", 20000, False)
    mine = {"service_id": artist["service_id"]}

    foreign = await book_items(client, customer, artist, [mine, {"service_id": noor["service_id"]}])
    assert (foreign.status_code, foreign.json()["message"]) == (404, "Service not found")
    made_to_order = await book_items(client, customer, artist, [mine, {"service_id": quoted}])
    assert made_to_order.status_code == 409
    wrong_addon = await book_items(
        client, customer, artist, [mine, {"service_id": arms, "addons": [{"addon_id": classic_addon}]}]
    )
    assert (wrong_addon.status_code, wrong_addon.json()["message"]) == (
        422,
        "That add-on isn't offered with this service",
    )
    package_quantity = await book_items(client, customer, artist, [mine, {"service_id": arms, "quantity": 2}])
    assert package_quantity.status_code == 422
    assert (await client.get(f"{BOOKINGS}?scope=upcoming", headers=customer)).json()[
        "items"
    ] == []  # nothing was half-booked

    # Each item answers its own service's booking fields.
    _, bridal = await subcategory(client, "mehendi-bridal")
    await client.patch(f"/api/v1/admin/categories/{bridal}", headers=admin, json={"field_schema": [NAME_FIELD]})
    unanswered = await book_items(
        client, customer, artist, [{**mine, "answers": {"bride_name": "Sara"}}, {"service_id": arms}]
    )
    assert (unanswered.status_code, unanswered.json()["message"]) == (422, "“Bride's name” is required")
    answered = await book_items(
        client,
        customer,
        artist,
        [{**mine, "answers": {"bride_name": "Sara"}}, {"service_id": arms, "answers": {"bride_name": "Zoya"}}],
    )
    assert answered.status_code == 201, answered.text
    b = answered.json()
    assert [i["answers"][0]["value"] for i in b["items"]] == ["Sara", "Zoya"]
    assert [a["value"] for a in b["answers"]] == ["Sara"]  # the first item's, for single-service readers


async def test_a_long_service_name_keeps_its_more_suffix_within_the_column(client, engine):
    _, artist, customer = await setup(client, engine)
    long = await add_service(engine, artist, "L" * 120, 100000, 60)
    made = await book_items(client, customer, artist, [{"service_id": long}, {"service_id": artist["service_id"]}])
    assert made.status_code == 201, made.text
    name = made.json()["service_name"]
    assert len(name) == 120
    assert name.endswith("L + 1 more")


# --- time -----------------------------------------------------------------------------------------


async def test_slots_fit_all_the_services_back_to_back(client, engine):
    _, artist, customer = await setup(client, engine)
    arms = await add_service(engine, artist, "Bridal Full Arms", 300000, 120)
    # Default hours 08:00-20:00: 3 h fits until a 17:00 start; 3 h + 2 h until 15:00.
    assert await free_hours(client, artist, [artist["service_id"]]) == list(range(8, 18))
    assert await free_hours(client, artist, [artist["service_id"], arms]) == list(range(8, 16))

    base = f"/api/v1/artists/{artist['id']}/availability?date={ist_day(5)}&service_id={artist['service_id']}"
    assert (await client.get(f"{base}&service_id=00000000-0000-0000-0000-000000000000")).status_code == 404
    assert (await client.get(f"{base}&service_id={artist['service_id']}")).status_code == 422
    assert (await client.get(f"/api/v1/artists/{artist['id']}/availability?date={ist_day(5)}")).status_code == 422

    late = await book_items(
        client, customer, artist, [{"service_id": artist["service_id"]}, {"service_id": arms}], slot(5, 16)
    )
    assert (late.status_code, late.json()["message"]) == (422, "Pick one of the offered times")


async def test_a_booking_holds_its_total_duration(client, engine):
    _, artist, customer = await setup(client, engine)
    arms = await add_service(engine, artist, "Bridal Full Arms", 300000, 120)
    both = await book_items(client, customer, artist, [{"service_id": artist["service_id"]}, {"service_id": arms}])
    assert both.status_code == 201, both.text  # 11:00-16:00
    assert await free_hours(client, artist, [arms]) == [8, 9, 16, 17, 18]
    overlapping = await book_items(client, customer, artist, [{"service_id": arms}], slot(5, 14))
    assert (overlapping.status_code, overlapping.json()["message"]) == (
        409,
        "That time was just taken. Pick another slot.",
    )
    assert (await book_items(client, customer, artist, [{"service_id": arms}], slot(5, 16))).status_code == 201


async def test_a_move_needs_room_for_every_service(client, engine):
    _, artist, customer = await setup(client, engine)
    arms = await add_service(engine, artist, "Bridal Full Arms", 300000, 120)
    b = (
        await book_items(client, customer, artist, [{"service_id": artist["service_id"]}, {"service_id": arms}])
    ).json()
    accepted = await client.post(f"/api/v1/artists/me/bookings/{b['id']}/accept", headers=artist["headers"])
    assert accepted.status_code == 200, accepted.text
    url = f"{BOOKINGS}/{b['id']}/reschedule"

    too_late = await client.post(url, headers=customer, json={"start_at": slot(6, 16)})  # 3 h alone would fit
    assert (too_late.status_code, too_late.json()["message"]) == (422, "Pick one of the offered times")
    moved = await client.post(url, headers=customer, json={"start_at": slot(6, 15)})
    assert moved.status_code == 200, moved.text
    pending = moved.json()["reschedule"]
    assert datetime.fromisoformat(pending["end_at"]) - datetime.fromisoformat(pending["start_at"]) == timedelta(hours=5)


async def test_every_service_on_a_completed_booking_counts_on_the_storefront(client, engine):
    _, artist, customer = await setup(client, engine)
    arms = await add_service(engine, artist, "Bridal Full Arms", 300000, 120)
    b = (
        await book_items(client, customer, artist, [{"service_id": artist["service_id"]}, {"service_id": arms}])
    ).json()
    async with engine.begin() as conn:
        await conn.execute(text("UPDATE booking SET status='completed' WHERE id=:i"), {"i": b["id"]})
    services = (await client.get(f"/api/v1/artists/{artist['id']}")).json()["services"]
    assert {s["id"]: s["booking_count"] for s in services} == {artist["service_id"]: 1, arms: 1}


# --- quotes and storage ---------------------------------------------------------------------------


async def test_an_accepted_quote_books_one_item(client, engine):
    _, artist, customer = await setup(client, engine)
    enquiry = await client.post(
        "/api/v1/enquiries",
        headers=customer,
        json={
            "artist_id": artist["id"],
            "event_date": str(ist_day(10)),
            "details": "Bridal mehendi for me and two bridesmaids, both hands",
        },
    )
    assert enquiry.status_code == 201, enquiry.text
    e = enquiry.json()
    quoted = await client.post(
        f"/api/v1/artists/me/enquiries/{e['id']}/quote",
        headers=artist["headers"],
        json={"price_paise": 750000, "duration_minutes": 120, "valid_until": str(ist_day(7))},
    )
    assert quoted.status_code == 200, quoted.text
    accepted = await client.post(
        f"/api/v1/enquiries/{e['id']}/accept", headers=customer, json={"start_at": slot(5, 11), "address": ADDRESS}
    )
    assert accepted.status_code == 201, accepted.text
    b = (await client.get(f"{BOOKINGS}/{accepted.json()['booking_id']}", headers=customer)).json()
    assert [
        (
            i["service_id"],
            i["service_name"],
            i["duration_minutes"],
            i["unit_price_paise"],
            i["quantity"],
            i["line_paise"],
        )
        for i in b["items"]
    ] == [(None, "Custom quote", 120, 750000, 1, 750000)]


async def test_the_migration_backfills_one_item_per_existing_booking(client, engine):
    """Downgrading drops items; upgrading rebuilds each booking's one item from its own columns, add-ons included."""
    _, artist, customer = await setup(client, engine)
    guests = await add_addon(engine, artist["service_id"], "Guest mehendi", 50000, True)
    made = await client.post(
        BOOKINGS,
        headers=customer,
        json={
            "artist_id": artist["id"],
            "service_id": artist["service_id"],
            "start_at": slot(),
            "address": ADDRESS,
            "addons": [{"addon_id": guests, "guests": 4}],
        },
    )
    assert made.status_code == 201, made.text
    before = made.json()

    cfg = Config("alembic.ini")
    cfg.set_main_option("sqlalchemy.url", TEST_DATABASE_URL)
    await engine.dispose()
    await asyncio.to_thread(downgrade, cfg, "17259fe1e83b")
    async with engine.connect() as conn:
        assert (await conn.execute(text("SELECT to_regclass('booking_item')"))).scalar() is None
    await engine.dispose()
    await asyncio.to_thread(upgrade, cfg, "head")
    await engine.dispose()  # the table is new: drop connections that cached the old one

    after = (await client.get(f"{BOOKINGS}/{before['id']}", headers=customer)).json()
    strip = [{k: v for k, v in i.items() if k != "id"} for i in before["items"]]
    assert [{k: v for k, v in i.items() if k != "id"} for i in after["items"]] == strip
    assert after["items"][0]["unit_price_paise"] == 550000
    assert after["items"][0]["line_paise"] == after["subtotal_paise"] == 750000
    assert after["addons"] == before["addons"]
