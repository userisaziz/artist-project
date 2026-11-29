"""Feed contract: approved artists publish photo posts and articles; customers read the feed (For you,
Following, Stories & guides), open articles, like posts and follow artists."""

import pytest_asyncio
from sqlalchemy import text

from app.core.rate_limit import Limit
from app.feed.dependencies import posts_per_user
from app.feed.utils import excerpt, read_minutes
from tests.support.artist import approved_artist
from tests.support.auth import ADULT_DOB, sign_in
from tests.support.booking import setup
from tests.support.catalog import seed_categories
from tests.support.queries import count_statements
from tests.support.upload import upload_key

MINE = "/api/v1/artists/me/posts"
FEED = "/api/v1/feed"


@pytest_asyncio.fixture(autouse=True)
async def categories_seeded(engine):
    await seed_categories(engine)


async def photo_post(client, artist: dict, caption: str = "Priya's bridal set 💗", photos: int = 2, **extra):
    keys = [await upload_key(client, artist["headers"], "post") for _ in range(photos)]
    body = {
        "kind": "photos",
        "text": caption,
        "photos": [{"key": k, "width": 1080, "height": 1350} for k in keys],
        **extra,
    }
    return await client.post(MINE, headers=artist["headers"], json=body)


async def article(client, artist: dict, title: str = "How to get the darkest bridal mehendi stain", **extra):
    body = {
        "kind": "article",
        "topic": "guide",
        "title": title,
        "text": "The colour is decided long before the paste comes off.\n\n## 1. Book it 48 hours early\n\n"
        + "Henna keeps darkening for two days. " * 60,
        "cover": {"key": await upload_key(client, artist["headers"], "post"), "width": 1600, "height": 900},
        **extra,
    }
    return await client.post(MINE, headers=artist["headers"], json=body)


async def test_artist_publishes_a_photo_post_with_a_linked_service(client, engine):
    _, artist, _ = await setup(client, engine)

    response = await photo_post(client, artist, service_id=artist["service_id"])

    assert response.status_code == 201, response.text
    p = response.json()
    assert (p["kind"], p["topic"], p["text"], p["like_count"]) == ("photos", "look", "Priya's bridal set 💗", 0)
    assert len(p["photos"]) == 2 and p["photos"][0]["url"].startswith("https://")
    assert p["service"] == {"id": artist["service_id"], "name": "Bridal Classic", "price_paise": 550000}
    assert p["artist"]["business_name"] == "Ayesha Mehendi Art"
    mine = (await client.get(MINE, headers=artist["headers"])).json()
    assert [i["id"] for i in mine["items"]] == [p["id"]]


async def test_articles_get_an_excerpt_and_reading_time(client, engine):
    _, artist, customer = await setup(client, engine)
    a = (await article(client, artist)).json()

    card = (await client.get(FEED, headers=customer)).json()["items"][0]
    full = (await client.get(f"{FEED}/posts/{a['id']}", headers=customer)).json()

    assert card["excerpt"] == "The colour is decided long before the paste comes off."
    assert card["read_minutes"] >= 2
    assert card["body"] is None
    assert full["body"].startswith("The colour is decided")
    assert full["cover_url"].startswith("https://")
    assert full["artist"]["rating_count"] == 0


async def test_posts_are_validated(client, engine):
    admin, artist, _ = await setup(client, engine)
    rival = await approved_artist(client, engine, "+919845091002", admin, name="Meher by Riya")
    stolen = await upload_key(client, rival["headers"], "post")

    no_photos = await client.post(MINE, headers=artist["headers"], json={"kind": "photos", "text": "x", "photos": []})
    untitled = await client.post(MINE, headers=artist["headers"], json={"kind": "article", "text": "body"})
    foreign_key = await client.post(
        MINE,
        headers=artist["headers"],
        json={"kind": "photos", "text": "x", "photos": [{"key": stolen, "width": 10, "height": 10}]},
    )
    foreign_service = await photo_post(client, artist, service_id=rival["service_id"])
    contact = await photo_post(client, artist, caption="WhatsApp 98450 67890 to book")

    assert no_photos.status_code == 422
    assert untitled.status_code == 422
    assert foreign_key.status_code == 422
    assert foreign_service.status_code == 422
    assert contact.status_code == 422


async def test_only_approved_artists_post(client, engine):
    headers = await sign_in(client, "+919845066609", role="artist")

    response = await client.post(MINE, headers=headers, json={"kind": "photos", "text": "x", "photos": []})

    assert response.status_code in (404, 409, 422)
    assert (await client.get(FEED, headers=headers)).status_code == 403


async def test_feed_tabs_newest_first_with_paging(client, engine):
    admin, artist, customer = await setup(client, engine)
    rival = await approved_artist(client, engine, "+919845091002", admin, name="Meher by Riya")
    p1 = (await photo_post(client, artist, "first")).json()
    a1 = (await article(client, rival)).json()
    p2 = (await photo_post(client, rival, "third")).json()
    await client.put(f"{FEED}/artists/{artist['id']}/follow", headers=customer)

    everything = (await client.get(FEED, headers=customer)).json()["items"]
    following = (await client.get(FEED, headers=customer, params={"tab": "following"})).json()["items"]
    stories = (await client.get(FEED, headers=customer, params={"tab": "stories"})).json()["items"]
    first = (await client.get(FEED, headers=customer, params={"limit": 2})).json()
    rest = (await client.get(FEED, headers=customer, params={"limit": 2, "cursor": first["next_cursor"]})).json()

    assert [i["id"] for i in everything] == [p2["id"], a1["id"], p1["id"]]
    assert [i["id"] for i in following] == [p1["id"]]
    assert following[0]["following"] is True
    assert [i["id"] for i in stories] == [a1["id"]]
    assert [i["id"] for i in first["items"] + rest["items"]] == [p2["id"], a1["id"], p1["id"]]


async def test_feed_search_matches_titles_text_and_artist_names(client, engine):
    admin, artist, customer = await setup(client, engine)
    rival = await approved_artist(client, engine, "+919845091002", admin, name="Meher by Riya")
    bridal = (await photo_post(client, artist, "Arabic bridal mehendi for Sana")).json()
    stain = (await article(client, rival, title="Darkest STAIN in 48 hours")).json()
    other = (await photo_post(client, rival, "Party glam look")).json()

    async def search(q: str, **params) -> list[str]:
        response = await client.get(FEED, headers=customer, params={"q": q, **params})
        assert response.status_code == 200, response.text
        return [i["id"] for i in response.json()["items"]]

    assert await search("bridal") == [bridal["id"]]
    assert await search("stain") == [stain["id"]]  # title, any case
    assert await search("meher") == [other["id"], stain["id"]]  # the artist's name
    assert await search("glam", tab="stories") == []  # tabs still apply
    assert await search("100%_") == []  # wildcards are literal
    assert await search("  ") == [other["id"], stain["id"], bridal["id"]]  # blank means no search
    assert (await client.get(FEED, headers=customer, params={"q": "x" * 61})).status_code == 422


async def test_posts_of_artists_no_longer_approved_disappear(client, engine):
    _, artist, customer = await setup(client, engine)
    p = (await photo_post(client, artist)).json()
    async with engine.begin() as conn:
        await conn.execute(text("UPDATE artist_profile SET status='rejected' WHERE id=:id"), {"id": artist["id"]})

    assert (await client.get(FEED, headers=customer)).json()["items"] == []
    assert (await client.get(f"{FEED}/posts/{p['id']}", headers=customer)).status_code == 404


async def test_liking_is_idempotent_and_counted(client, engine):
    _, artist, customer = await setup(client, engine)
    other = await sign_in(client, "+919845080002", role="customer")
    p = (await photo_post(client, artist)).json()
    like = f"{FEED}/posts/{p['id']}/like"

    first = await client.put(like, headers=customer)
    again = await client.put(like, headers=customer)
    await client.put(like, headers=other)
    seen = (await client.get(f"{FEED}/posts/{p['id']}", headers=customer)).json()
    undone = await client.delete(like, headers=customer)

    assert first.status_code == 200, first.text
    assert first.json() == {"liked": True, "like_count": 1}
    assert again.json() == {"liked": True, "like_count": 1}
    assert (seen["liked"], seen["like_count"]) == (True, 2)
    assert undone.json() == {"liked": False, "like_count": 1}


async def test_following_is_idempotent_and_needs_an_approved_artist(client, engine):
    _, artist, customer = await setup(client, engine)
    follow = f"{FEED}/artists/{artist['id']}/follow"

    assert (await client.put(follow, headers=customer)).json() == {"following": True}
    assert (await client.put(follow, headers=customer)).json() == {"following": True}
    assert (await client.delete(follow, headers=customer)).json() == {"following": False}
    unknown = "00000000-0000-0000-0000-000000000000"
    assert (await client.put(f"{FEED}/artists/{unknown}/follow", headers=customer)).status_code == 404


async def test_artists_see_who_follows_them_newest_first(client, engine):
    _, artist, customer = await setup(client, engine)
    second = await sign_in(client, "+919845077701", role="customer")
    await client.patch(
        "/api/v1/users/me",
        headers=second,
        json={"first_name": "Meera", "last_name": "Nair", "date_of_birth": ADULT_DOB},
    )
    await client.put(f"{FEED}/artists/{artist['id']}/follow", headers=customer)
    await client.put(f"{FEED}/artists/{artist['id']}/follow", headers=second)

    first = await client.get("/api/v1/artists/me/followers", headers=artist["headers"], params={"limit": 1})
    assert first.status_code == 200, first.text
    body = first.json()
    assert body["total"] == 2
    assert [f["name"] for f in body["items"]] == ["Meera N."]
    rest = await client.get(
        "/api/v1/artists/me/followers", headers=artist["headers"], params={"limit": 1, "cursor": body["next_cursor"]}
    )
    assert len(rest.json()["items"]) == 1 and rest.json()["next_cursor"] is None
    assert set(rest.json()["items"][0]) == {"name", "photo_url", "followed_at"}  # no ids, no phone numbers
    assert (await client.get("/api/v1/artists/me/followers", headers=customer)).status_code == 403


async def test_artist_deletes_only_their_own_post(client, engine):
    admin, artist, customer = await setup(client, engine)
    rival = await approved_artist(client, engine, "+919845091002", admin, name="Meher by Riya")
    p = (await photo_post(client, artist)).json()

    assert (await client.delete(f"{MINE}/{p['id']}", headers=rival["headers"])).status_code == 404
    assert (await client.delete(f"{MINE}/{p['id']}", headers=artist["headers"])).status_code == 204
    assert (await client.get(FEED, headers=customer)).json()["items"] == []


async def test_artist_edits_a_caption_and_nothing_else_on_the_post(client, engine):
    admin, artist, _ = await setup(client, engine)
    rival = await approved_artist(client, engine, "+919845091002", admin, name="Meher by Riya")
    p = (await photo_post(client, artist, caption="Priya's bridal set")).json()
    url = f"{MINE}/{p['id']}"

    edited = await client.patch(url, headers=artist["headers"], json={"text": "  Priya's bridal set, final  "})
    not_owner = await client.patch(url, headers=rival["headers"], json={"text": "Mine now"})

    assert edited.status_code == 200, edited.text
    assert edited.json()["text"] == "Priya's bridal set, final"
    assert {k: v for k, v in edited.json().items() if k != "text"} == {k: v for k, v in p.items() if k != "text"}
    assert not_owner.status_code == 404


async def test_article_edits_keep_the_title_rules_and_refresh_the_excerpt(client, engine):
    _, artist, _ = await setup(client, engine)
    a = (await article(client, artist)).json()
    url = f"{MINE}/{a['id']}"

    retitled = await client.patch(url, headers=artist["headers"], json={"title": "Darkest bridal stain, by Ayesha"})
    untitled = await client.patch(url, headers=artist["headers"], json={"title": None})
    short_title = await client.patch(url, headers=artist["headers"], json={"title": "Hi"})
    rebodied = await client.patch(url, headers=artist["headers"], json={"text": "A short new body."})

    assert retitled.json()["title"] == "Darkest bridal stain, by Ayesha"
    assert (untitled.status_code, short_title.status_code) == (422, 422)
    assert rebodied.json()["excerpt"] == "A short new body."
    assert rebodied.json()["title"] == "Darkest bridal stain, by Ayesha"


async def test_edits_follow_the_create_rules(client, engine):
    _, artist, _ = await setup(client, engine)
    p = (await photo_post(client, artist)).json()
    url = f"{MINE}/{p['id']}"

    responses = [
        await client.patch(url, headers=artist["headers"], json=body)
        for body in (
            {"text": "   "},
            {"text": None},
            {"text": "x" * 2201},
            {"title": "Photo posts have no title"},
            {"text": "WhatsApp 98450 67890 to book"},
        )
    ]

    assert [r.status_code for r in responses] == [422] * 5


async def test_posting_is_rate_limited(client, engine, override):
    _, artist, _ = await setup(client, engine)
    override(posts_per_user, lambda: Limit(hits=1, window_seconds=3600))

    assert (await photo_post(client, artist)).status_code == 201
    assert (await photo_post(client, artist)).status_code == 429


async def test_captions_have_their_own_length_limit(client, engine):
    _, artist, _ = await setup(client, engine)

    assert (await photo_post(client, artist, caption="a " * 1200)).status_code == 422


def test_excerpt_skips_headings_and_cuts_long_paragraphs_at_a_word():
    body = "## Before you start\n\n" + "henna " * 60 + "\n\nLater paragraph."

    cut = excerpt(body)

    assert cut.startswith("henna henna") and cut.endswith("…")
    assert len(cut) <= 201 and not cut[:-1].endswith(" ")
    assert read_minutes("word " * 401) == 3


async def test_fields_must_fit_the_kind_and_images_belong_to_one_post(client, engine):
    _, artist, _ = await setup(client, engine)
    key = await upload_key(client, artist["headers"], "post")
    photo = {"key": key, "width": 10, "height": 10}

    cover_on_photos = await client.post(
        MINE, headers=artist["headers"], json={"kind": "photos", "text": "x", "photos": [photo], "cover": photo}
    )
    photos_on_article = await client.post(
        MINE, headers=artist["headers"], json={"kind": "article", "title": "Title", "text": "x", "photos": [photo]}
    )
    duplicate = await client.post(
        MINE, headers=artist["headers"], json={"kind": "photos", "text": "x", "photos": [photo, photo]}
    )
    first = await client.post(MINE, headers=artist["headers"], json={"kind": "photos", "text": "x", "photos": [photo]})
    reused = await client.post(
        MINE, headers=artist["headers"], json={"kind": "article", "title": "Title", "text": "x", "cover": photo}
    )

    assert [r.status_code for r in (cover_on_photos, photos_on_article, duplicate)] == [422, 422, 422]
    assert first.status_code == 201
    assert reused.status_code == 409


async def test_like_counts_stay_exact_through_repeats(client, engine):
    _, artist, customer = await setup(client, engine)
    p = (await photo_post(client, artist)).json()
    like = f"{FEED}/posts/{p['id']}/like"

    for _ in range(3):
        await client.put(like, headers=customer)
    await client.delete(like, headers=customer)
    after = await client.delete(like, headers=customer)

    assert after.json() == {"liked": False, "like_count": 0}
    assert (await client.get(f"{FEED}/posts/{p['id']}", headers=customer)).json()["like_count"] == 0


async def test_a_linked_service_that_is_no_longer_approved_is_not_shown(client, engine):
    _, artist, customer = await setup(client, engine)
    p = (await photo_post(client, artist, service_id=artist["service_id"])).json()
    async with engine.begin() as conn:
        await conn.execute(
            text("UPDATE artist_service_item SET status='rejected' WHERE id=:id"), {"id": artist["service_id"]}
        )

    assert (await client.get(f"{FEED}/posts/{p['id']}", headers=customer)).json()["service"] is None


async def test_customer_reads_whether_they_follow_an_artist(client, engine):
    _, artist, customer = await setup(client, engine)
    follow = f"{FEED}/artists/{artist['id']}/follow"

    before = (await client.get(follow, headers=customer)).json()
    await client.put(follow, headers=customer)
    after = (await client.get(follow, headers=customer)).json()

    assert (before, after) == ({"following": False}, {"following": True})
    unknown = "00000000-0000-0000-0000-000000000000"
    assert (await client.get(f"{FEED}/artists/{unknown}/follow", headers=customer)).status_code == 404


async def test_feed_lists_one_artists_posts_for_their_storefront(client, engine):
    admin, artist, customer = await setup(client, engine)
    rival = await approved_artist(client, engine, "+919845091002", admin, name="Meher by Riya")
    own = (await photo_post(client, artist, "mine")).json()
    guide = (await article(client, artist)).json()
    await photo_post(client, rival, "theirs")

    items = (await client.get(FEED, headers=customer, params={"artist_id": artist["id"]})).json()["items"]

    assert [i["id"] for i in items] == [guide["id"], own["id"]]


async def test_the_feed_tab_costs_four_database_round_trips(client, engine):
    """The reader, the page (each artist's rating riding it as columns), the posts' photos, the featured strip."""
    _, artist, customer = await setup(client, engine)
    await photo_post(client, artist)

    async with count_statements(engine) as statements:
        assert (await client.get(FEED, headers=customer)).json()["items"]

    assert len(statements) == 4, [statement.split("\n")[0] for statement in statements]
