"""Public artist directory: who customers can find, what they see, and which slots are free."""

import uuid
from datetime import datetime, timedelta

import pytest_asyncio
from sqlalchemy import text

from tests.support.artist import approved_artist, complete_profile
from tests.support.auth import CUSTOMER_PHONE, admin_headers, sign_in
from tests.support.booking import book
from tests.support.catalog import categories, seed_categories
from tests.support.directory import IST, ist_day, slot
from tests.support.queries import count_statements


@pytest_asyncio.fixture(autouse=True)
async def categories_seeded(engine):
    await seed_categories(engine)


async def test_directory_lists_only_approved_artists(client, engine):
    admin = await admin_headers(client, engine)
    ayesha = await approved_artist(client, engine, "+919845081001", admin)
    await complete_profile(client, await sign_in(client, "+919845081002"))  # a draft: never listed

    body = (await client.get("/api/v1/artists")).json()
    assert [a["id"] for a in body["items"]] == [ayesha["id"]]
    card = body["items"][0]
    assert card["business_name"] == "Ayesha Mehendi Art"
    assert card["city"] == "Bangalore"
    assert card["from_price_paise"] == 550000
    assert card["categories"] == [{"id": (await categories(client))["mehendi"], "name": "Mehendi"}]
    assert card["cover_url"].startswith("https://fake.storage/card/")
    assert card["photo_url"].startswith("https://fake.storage/card/")
    assert set(card) == {
        "id",
        "business_name",
        "city",
        "locality",
        "photo_url",
        "cover_url",
        "photo_urls",
        "categories",
        "from_price_paise",
        "rating",
        "review_count",
        "distance_km",
        "free_on",
        "id_verified",
    }
    assert (card["rating"], card["review_count"]) == (None, 0)
    assert body["next_cursor"] is None


async def test_directory_filters_and_pages(client, engine):
    admin = await admin_headers(client, engine)
    ayesha = await approved_artist(client, engine, "+919845081001", admin)
    noor = await approved_artist(client, engine, "+919845081002", admin, name="Henna by Noor", city="Pune")
    cats = await categories(client)

    async def ids(query: str) -> list[str]:
        return [a["id"] for a in (await client.get(f"/api/v1/artists{query}")).json()["items"]]

    assert await ids("?city=Pune") == [noor["id"]]
    assert await ids("?q=henna") == [noor["id"]]
    assert set(await ids("?q=bridal classic")) == {ayesha["id"], noor["id"]}  # service names match too
    assert await ids(f"?category_id={cats['makeup']}") == []
    assert set(await ids(f"?category_id={cats['mehendi']}")) == {ayesha["id"], noor["id"]}

    first = (await client.get("/api/v1/artists?limit=1")).json()
    assert first["items"][0]["id"] == noor["id"]  # most recently approved first
    second = (await client.get(f"/api/v1/artists?limit=1&cursor={first['next_cursor']}")).json()
    assert [a["id"] for a in second["items"]] == [ayesha["id"]]
    assert second["next_cursor"] is None


async def test_artist_detail_shows_only_public_parts(client, engine):
    admin = await admin_headers(client, engine)
    ayesha = await approved_artist(client, engine, "+919845081001", admin)
    cats = await categories(client)
    sub = next(c for c in (await client.get("/api/v1/categories")).json() if c["slug"] == "makeup")["subcategories"][0]
    pending = await client.post(
        "/api/v1/artists/me/custom-services",
        headers=ayesha["headers"],
        json={
            "subcategory_id": sub["id"],
            "name": "Glitter add-on",
            "price_paise": 50000,
            "duration_minutes": 30,
        },
    )
    assert pending.status_code == 201

    detail = (await client.get(f"/api/v1/artists/{ayesha['id']}")).json()
    assert [s["name"] for s in detail["services"]] == ["Bridal Classic"]  # the pending custom one stays hidden
    service = detail["services"][0]
    assert service["category"] == {"id": cats["mehendi"], "name": "Mehendi"}
    assert service["subcategory"]["name"] == "Bridal"
    assert len(detail["photos"]) == 6
    assert detail["completed_bookings"] == 0
    assert detail["member_since"] is not None
    for private in ("kyc", "rejection_reason", "owner", "status"):
        assert private not in detail

    draft = await complete_profile(client, await sign_in(client, "+919845081002"))
    assert (await client.get(f"/api/v1/artists/{draft['id']}")).status_code == 404
    assert (await client.get(f"/api/v1/artists/{uuid.uuid4()}")).status_code == 404


async def test_availability_blocks_overlapping_slots(client, engine):
    admin = await admin_headers(client, engine)
    ayesha = await approved_artist(client, engine, "+919845081001", admin)
    customer = await sign_in(client, CUSTOMER_PHONE, role="customer")
    booked = await client.post(
        "/api/v1/bookings",
        headers=customer,
        json={
            "artist_id": ayesha["id"],
            "service_id": ayesha["service_id"],
            "start_at": slot(5, 11),
            "address": "Koramangala",
        },
    )
    assert booked.status_code == 201

    day = ist_day(5)
    body = (
        await client.get(f"/api/v1/artists/{ayesha['id']}/availability?date={day}&service_id={ayesha['service_id']}")
    ).json()
    assert body["date"] == day.isoformat()
    hours = {datetime.fromisoformat(s["start_at"]).astimezone(IST).hour: s["available"] for s in body["slots"]}
    # A 3 h service in the default 08–20 day: 08–11 ends as the 11–14 booking starts; 09:00 to 13:00 run into it;
    # 14:00 onwards is free, and 17:00 is the last start that ends by closing.
    assert list(hours) == list(range(8, 18))
    assert [hour for hour, free in hours.items() if free] == [8, 14, 15, 16, 17]


async def test_availability_respects_lead_time_and_range(client, engine, travel):
    admin = await admin_headers(client, engine)
    ayesha = await approved_artist(client, engine, "+919845081001", admin)
    today = ist_day(0)
    travel(lambda: datetime(today.year, today.month, today.day, 10, 30, tzinfo=IST))
    url = f"/api/v1/artists/{ayesha['id']}/availability?service_id={ayesha['service_id']}&date="

    slots = (await client.get(url + today.isoformat())).json()["slots"]
    free = [datetime.fromisoformat(s["start_at"]).astimezone(IST).hour for s in slots if s["available"]]
    assert free == [13, 14, 15, 16, 17]  # 12:00 is less than 2 h after 10:30

    assert (await client.get(url + (today - timedelta(days=1)).isoformat())).status_code == 422
    assert (await client.get(url + (today + timedelta(days=61)).isoformat())).status_code == 422
    assert (
        await client.get(f"/api/v1/artists/{ayesha['id']}/availability?date={today}&service_id={uuid.uuid4()}")
    ).status_code == 404


async def test_directory_hides_artists_and_services_admins_withdrew(client, engine):
    admin = await admin_headers(client, engine)
    ayesha = await approved_artist(client, engine, "+919845081001", admin)
    async with engine.begin() as conn:
        await conn.execute(text("UPDATE artist_profile SET status='rejected' WHERE id=:i"), {"i": ayesha["id"]})
    assert (await client.get("/api/v1/artists")).json()["items"] == []
    assert (await client.get(f"/api/v1/artists/{ayesha['id']}")).status_code == 404


async def test_an_approved_artist_with_nothing_bookable_is_left_out_of_search_but_their_storefront_loads(
    client, engine
):
    admin = await admin_headers(client, engine)
    ayesha = await approved_artist(client, engine, "+919845081001", admin)
    noor = await approved_artist(client, engine, "+919845081002", admin, name="Henna by Noor")
    async with engine.begin() as conn:
        await conn.execute(
            text("UPDATE artist_service_item SET status='pending' WHERE artist_id=:i"), {"i": noor["id"]}
        )

    for query in ("", "?q=henna", "?sort=rating", "?near_lat=12.93&near_lng=77.62"):
        body = (await client.get(f"/api/v1/artists{query}")).json()
        assert noor["id"] not in [a["id"] for a in body["items"]], query
    listed = (await client.get("/api/v1/artists")).json()
    assert ([a["id"] for a in listed["items"]], listed["total"]) == ([ayesha["id"]], 1)
    assert (await client.get(f"/api/v1/artists/{noor['id']}")).status_code == 200


async def test_public_reads_are_limited_per_ip(client, override):
    from app.core.rate_limit import Limit
    from app.directory.dependencies import public_reads_per_ip

    override(public_reads_per_ip, lambda: Limit(hits=2, window_seconds=60))
    assert [(await client.get("/api/v1/artists")).status_code for _ in range(3)] == [200, 200, 429]


async def test_listing_artists_costs_three_database_round_trips(client, engine):
    """The listing is the screen the app opens on, and every round trip is ~300 ms away.

    Three statements: the page (carrying each card's rating and the matched total), its photos, its categories.
    The ratings and the total ride the page query as columns — no separate statement — and the services (with
    their templates and addons) are not loaded: the card's price comes from the search query instead.
    """
    admin = await admin_headers(client, engine)
    await approved_artist(client, engine, "+919845081001", admin)

    async with count_statements(engine) as statements:
        assert (await client.get("/api/v1/artists")).json()["items"]

    assert len(statements) == 3, [statement.split("\n")[0] for statement in statements]


async def test_opening_an_artist_costs_six_database_round_trips(client, engine):
    """The detail screen used to pay sixteen round trips — and one per day it searched for the next free slot.

    Six, whatever the artist's calendar: the profile carrying every stat the page shows (rating, completed
    bookings, reply time, the week's hours, days off, held bookings, service categories and per-service counts)
    as columns, then the profile's own selectins — categories, services, photos, templates, addons.
    """
    admin = await admin_headers(client, engine)
    artist = await approved_artist(client, engine, "+919845081002", admin)

    async with count_statements(engine) as statements:
        assert (await client.get(f"/api/v1/artists/{artist['id']}")).json()["business_name"]

    assert len(statements) == 6, [statement.split("\n")[0] for statement in statements]


async def test_storefront_counts_completed_bookings_per_service(client, engine):
    admin = await admin_headers(client, engine)
    ayesha = await approved_artist(client, engine, "+919845081001", admin)
    customer = await sign_in(client, CUSTOMER_PHONE, role="customer")
    for days in (5, 6):
        booked = await book(client, customer, ayesha, slot(days, 11))
        assert booked.status_code == 201, booked.text
    async with engine.begin() as conn:  # one done, one still upcoming
        await conn.execute(text("UPDATE booking SET status='completed' WHERE id=:i"), {"i": booked.json()["id"]})

    detail = (await client.get(f"/api/v1/artists/{ayesha['id']}")).json()

    assert detail["services"][0]["booking_count"] == 1
    assert detail["completed_bookings"] == 1


async def test_storefront_shows_the_next_day_with_a_free_slot(client, engine, travel):
    admin = await admin_headers(client, engine)
    ayesha = await approved_artist(client, engine, "+919845081001", admin)
    today = ist_day(0)
    url = f"/api/v1/artists/{ayesha['id']}"

    travel(lambda: datetime(today.year, today.month, today.day, 10, 30, tzinfo=IST))
    morning = (await client.get(url)).json()
    travel(lambda: datetime(today.year, today.month, today.day, 19, 0, tzinfo=IST))
    evening = (await client.get(url)).json()

    assert morning["next_free_date"] == today.isoformat()  # 13:00 onwards is still open
    assert evening["next_free_date"] == (today + timedelta(days=1)).isoformat()  # nothing left today


async def test_storefront_reply_time_is_the_median_once_there_are_enough_replies(client, engine, travel):
    admin = await admin_headers(client, engine)
    ayesha = await approved_artist(client, engine, "+919845081001", admin)
    customer = await sign_in(client, CUSTOMER_PHONE, role="customer")
    chat = (await client.post("/api/v1/conversations", headers=customer, json={"artist_id": ayesha["id"]})).json()
    start = datetime(2026, 10, 9, 9, 0, tzinfo=IST)
    url = f"/api/v1/artists/{ayesha['id']}"

    async def exchange(hour: int, gap_minutes: int) -> None:
        asked = start + timedelta(hours=hour)
        travel(asked)
        await client.post(f"/api/v1/conversations/{chat['id']}/messages", headers=customer, json={"text": "Free?"})
        travel(asked + timedelta(minutes=gap_minutes))
        await client.post(
            f"/api/v1/artists/me/conversations/{chat['id']}/messages", headers=ayesha["headers"], json={"text": "Yes"}
        )

    for hour, gap in enumerate((50, 10, 40, 20)):
        await exchange(hour, gap)
    too_few = (await client.get(url)).json()["reply_minutes"]
    await exchange(4, 30)
    enough = (await client.get(url)).json()["reply_minutes"]

    assert too_few is None  # four replies are not a pattern yet
    assert enough == 30  # median of 10, 20, 30, 40, 50


async def test_only_artists_with_an_id_on_file_are_shown_as_verified(client, engine):
    admin = await admin_headers(client, engine)
    artist = await approved_artist(client, engine, "+919845033331", admin)
    card = (await client.get("/api/v1/artists")).json()["items"][0]
    assert card["id_verified"] is True
    assert (await client.get(f"/api/v1/artists/{artist['id']}")).json()["id_verified"] is True

    async with engine.begin() as conn:  # approved without an ID (an older profile, or an admin override)
        await conn.execute(text("DELETE FROM artist_kyc WHERE artist_id = :a"), {"a": artist["id"]})
    assert (await client.get("/api/v1/artists")).json()["items"][0]["id_verified"] is False
    assert (await client.get(f"/api/v1/artists/{artist['id']}")).json()["id_verified"] is False
