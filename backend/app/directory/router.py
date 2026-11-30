import uuid
from datetime import date

from fastapi import APIRouter, Depends, Query

from app.artist.models import ArtistProfile
from app.directory.dependencies import (
    booked_services,
    get_directory_service,
    limit_public_reads,
    search_filters,
    valid_artist_id,
)
from app.directory.schemas import ArtistCardPage, ArtistPublic, AvailabilityOut
from app.directory.service import DirectoryService
from app.directory.utils import SearchFilters
from app.review.dependencies import get_review_service
from app.review.schemas import ReviewPage
from app.review.service import ReviewService
from app.shared.responses import errors

# Public: no sign-in needed to browse artists. Registered after the /artists/me routers so "me" never reads as an id.
router = APIRouter(
    prefix="/artists", tags=["directory"], responses=errors(404, 422, 429), dependencies=[Depends(limit_public_reads)]
)


@router.get(
    "",
    response_model=ArtistCardPage,
    status_code=200,
    summary="Browse and search approved artists",
    description=(
        "Filters combine; `sort=nearest` needs `near_lat`/`near_lng`. With a point, `city` is ignored and results "
        "are limited to `radius_km` (sent, or widened 5 → 10 → 20 km until 3 artists match, else unlimited); "
        "`radius_km` in the response is the radius applied and the cursor keeps it. `total` is null for a "
        "free-date search."
    ),
)
async def list_artists(
    filters: SearchFilters = Depends(search_filters),
    limit: int = Query(20, ge=1, le=50),
    cursor: str | None = None,
    directory: DirectoryService = Depends(get_directory_service),
) -> dict:
    return await directory.search(filters, limit, cursor)


@router.get("/{artist_id}", response_model=ArtistPublic, summary="An approved artist's public profile", status_code=200)
async def get_artist(artist_id: uuid.UUID, directory: DirectoryService = Depends(get_directory_service)) -> dict:
    return await directory.detail(artist_id)


@router.get(
    "/{artist_id}/availability",
    response_model=AvailabilityOut,
    summary="Bookable slots for one day",
    description=(
        "Repeat `service_id` for a booking of several services: each slot fits all of them back to back. "
        "Repeat `quantity` alongside (one per service, by position; omitted = 1 each): a service whose "
        "`duration_per_unit` is true takes its duration once per unit."
    ),
    status_code=200,
)
async def get_availability(
    services: list[tuple[uuid.UUID, int]] = Depends(booked_services),
    artist: ArtistProfile = Depends(valid_artist_id),
    date: date = Query(..., description="An IST calendar date, YYYY-MM-DD"),
    directory: DirectoryService = Depends(get_directory_service),
) -> dict:
    return await directory.availability(artist, date, services)


@router.get(
    "/{artist_id}/reviews",
    response_model=ReviewPage,
    summary="An artist's public reviews and rating summary",
    status_code=200,
)
async def list_artist_reviews(
    artist: ArtistProfile = Depends(valid_artist_id),
    limit: int = Query(10, ge=1, le=50),
    cursor: str | None = None,
    reviews: ReviewService = Depends(get_review_service),
) -> dict:
    items, next_cursor, summary = await reviews.public_list(artist.id, limit, cursor)
    return {"items": items, "next_cursor": next_cursor, "summary": summary}
