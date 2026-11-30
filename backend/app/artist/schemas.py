"""API contracts for artist onboarding and its admin review. Image fields are URLs built
from storage keys at response time (see presenters.py); keys go in, URLs come out."""

import uuid
from datetime import date, datetime
from typing import Annotated, Any

from pydantic import Field, StringConstraints, model_validator

from app.artist.constants import (
    ADDON_NAME_MAX_LENGTH,
    INCLUDED_ITEM_MAX_LENGTH,
    MAX_ADDONS,
    MAX_EXPERIENCE_YEARS,
    MAX_HOUR_BLOCKS,
    MAX_INCLUDED_ITEMS,
    MAX_PRICE_PAISE,
    MAX_QUANTITY,
    MAX_TRAVEL_RADIUS_KM,
    MIN_TRAVEL_RADIUS_KM,
    WEEKDAYS,
    Language,
    PricingUnit,
    QuantityUnit,
)
from app.shared.enums import ArtistServiceStatus, ArtistStatus
from app.shared.schemas import APIModel, ORMModel
from app.subcategory_request.schemas import SuggestedSubcategoryIn, SuggestedSubcategoryOut


class CategoryOut(ORMModel):
    id: int
    slug: str
    name: str


class ProfileIn(APIModel):
    business_name: str = Field(min_length=1, max_length=120)
    city: str = Field(min_length=1, max_length=60)
    category_ids: list[int] = Field(min_length=1, max_length=6)
    photo_key: str | None = Field(default=None, max_length=255)
    bio: str | None = Field(default=None, max_length=1000)
    experience_years: int | None = Field(default=None, ge=0, le=MAX_EXPERIENCE_YEARS)
    languages: list[Language] = Field(default_factory=list, max_length=len(Language))  # repeats are dropped


class DetailsIn(APIModel):
    """PATCH /artists/me/details: only the fields sent change."""

    experience_years: int | None = Field(default=None, ge=0, le=MAX_EXPERIENCE_YEARS)
    languages: list[Language] | None = Field(default=None, max_length=len(Language))  # repeats are dropped


class LocationIn(APIModel):
    area_id: int = Field(gt=0)  # from GET /areas; sets the area name and the city
    pincode: str = Field(pattern=r"^[1-9][0-9]{5}$")  # Indian PIN: six digits, never a leading 0
    address_line: Annotated[str, StringConstraints(strip_whitespace=True, max_length=120)] | None = None
    latitude: float | None = Field(default=None, ge=-90, le=90)
    longitude: float | None = Field(default=None, ge=-180, le=180)

    @model_validator(mode="after")
    def both_or_neither(self) -> "LocationIn":
        if (self.latitude is None) != (self.longitude is None):
            raise ValueError("Send latitude and longitude together")
        return self


IncludedItem = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, max_length=INCLUDED_ITEM_MAX_LENGTH)
]


class AddonIn(APIModel):
    name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=ADDON_NAME_MAX_LENGTH)]
    price_paise: int = Field(gt=0, le=MAX_PRICE_PAISE)
    per_person: bool = False  # priced per guest ("+₹500 / person")


class AddonOut(APIModel):
    id: uuid.UUID
    name: str
    price_paise: int
    per_person: bool


class ServiceExtrasIn(APIModel):
    """Optional on create; on an edit, a list that is sent replaces the old one and an omitted one stays.
    `photo_key` likewise: sent replaces (null removes the photo), omitted keeps it."""

    included_items: list[IncludedItem] | None = Field(default=None, max_length=MAX_INCLUDED_ITEMS)
    addons: list[AddonIn] | None = Field(default=None, max_length=MAX_ADDONS)
    photo_key: str | None = Field(default=None, max_length=255)  # an upload with purpose "service"


class ServiceIn(ServiceExtrasIn):
    """Onboarding: a service from the admin's list, with the artist's own price and duration."""

    template_id: int
    price_paise: int = Field(gt=0, le=MAX_PRICE_PAISE)
    duration_minutes: int = Field(gt=0, le=1440)
    description: str | None = Field(default=None, max_length=1000)
    pricing_unit: PricingUnit = PricingUnit.package
    quantity_unit: QuantityUnit | None = None  # per_unit: defaults to the category's unit
    min_quantity: int = Field(default=1, ge=1, le=MAX_QUANTITY)
    duration_per_unit: bool | None = None  # per_unit: duration is per unit; unsent = on for person/hour units
    attributes: dict[str, Any] = Field(default_factory=dict)  # the subcategory's listing fields (app.catalog.fields)


class ServicePatch(ServiceExtrasIn):
    price_paise: int | None = Field(default=None, gt=0, le=MAX_PRICE_PAISE)
    duration_minutes: int | None = Field(default=None, gt=0, le=1440)
    description: str | None = Field(default=None, max_length=1000)
    pricing_unit: PricingUnit | None = None
    quantity_unit: QuantityUnit | None = None
    min_quantity: int | None = Field(default=None, ge=1, le=MAX_QUANTITY)
    duration_per_unit: bool | None = None  # per_unit: duration is per unit; always false for a package
    attributes: dict[str, Any] | None = None  # sent replaces all of them


class ServiceOut(APIModel):
    id: uuid.UUID
    category_id: int
    subcategory_id: int  # the same column; pre-#6 rows and suggestion-waiting rows point at a top-level category
    template_id: int | None  # None = custom service
    name: str
    price_paise: int
    duration_minutes: int
    pricing_unit: PricingUnit
    quantity_unit: QuantityUnit | None
    min_quantity: int
    duration_per_unit: bool  # booked time = duration_minutes x quantity when true
    attributes: dict[str, Any]  # answers to the subcategory's listing fields, by field key
    description: str | None = None
    included_items: list[str]
    addons: list[AddonOut]
    photo_url: str | None = None
    status: ArtistServiceStatus
    rejection_reason: str | None
    suggested_subcategory: SuggestedSubcategoryOut | None = None  # the artist's own suggestion it was filed under


class CustomServiceIn(ServiceExtrasIn):
    """After approval: the artist's own service under any active subcategory, or under a subcategory they suggest
    (exactly one of the two); waits for admin review."""

    subcategory_id: int | None = None
    suggested_subcategory: SuggestedSubcategoryIn | None = None
    name: str = Field(min_length=1, max_length=120)
    price_paise: int = Field(gt=0, le=100_000_000)
    duration_minutes: int = Field(gt=0, le=1440)
    description: str | None = Field(default=None, max_length=1000)
    pricing_unit: PricingUnit = PricingUnit.package
    quantity_unit: QuantityUnit | None = None
    min_quantity: int = Field(default=1, ge=1, le=MAX_QUANTITY)
    duration_per_unit: bool | None = None  # per_unit: duration is per unit; unsent = on for person/hour units

    @model_validator(mode="after")
    def one_place(self) -> "CustomServiceIn":
        if (self.subcategory_id is None) == (self.suggested_subcategory is None):
            raise ValueError("Pick a subcategory or suggest one, not both")
        return self


class CustomServicePatch(ServiceExtrasIn):
    subcategory_id: int | None = None
    name: str | None = Field(default=None, min_length=1, max_length=120)
    price_paise: int | None = Field(default=None, gt=0, le=100_000_000)
    duration_minutes: int | None = Field(default=None, gt=0, le=1440)
    description: str | None = Field(default=None, max_length=1000)
    pricing_unit: PricingUnit | None = None
    quantity_unit: QuantityUnit | None = None
    min_quantity: int | None = Field(default=None, ge=1, le=MAX_QUANTITY)
    duration_per_unit: bool | None = None  # per_unit: duration is per unit; always false for a package


class PhotoIn(APIModel):
    key: str = Field(min_length=1, max_length=255)
    width: int = Field(gt=0, le=20_000)
    height: int = Field(gt=0, le=20_000)


class PhotoOrder(APIModel):
    photo_ids: list[uuid.UUID]


class KycIn(APIModel):
    # Format and checksum are checked in the service so errors keep the {code, message} contract.
    aadhaar_number: str = Field(max_length=20)
    front_key: str = Field(min_length=1, max_length=255)
    back_key: str = Field(min_length=1, max_length=255)


class KycOut(APIModel):
    """What the artist sees about their own identity proof: never the number, keys or images."""

    aadhaar_last4: str


class PhotoOut(APIModel):
    id: uuid.UUID
    key: str
    width: int
    height: int
    thumb_url: str
    card_url: str
    full_url: str


class ArtistProfileOut(APIModel):
    id: uuid.UUID
    status: ArtistStatus
    business_name: str
    city: str
    area_id: int | None
    locality: str | None
    pincode: str | None
    address_line: str | None
    latitude: float | None
    longitude: float | None
    bio: str | None
    experience_years: int | None
    languages: list[str]
    photo_key: str | None
    photo_url: str | None
    categories: list[CategoryOut]
    services: list[ServiceOut]
    photos: list[PhotoOut]  # first = cover
    kyc: KycOut | None
    rejection_reason: str | None
    submitted_at: datetime | None
    reviewed_at: datetime | None


class RejectIn(APIModel):
    """A required reason (reject an artist or a service, cancel a booking); whitespace alone doesn't count."""

    reason: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=500)]


class PhotoRemovalIn(APIModel):
    """Why an admin took a portfolio photo down; shown to the artist. Optional; blank counts as none."""

    reason: Annotated[str, StringConstraints(strip_whitespace=True, max_length=500)] | None = None


class ArtistOwner(ORMModel):
    id: uuid.UUID
    phone: str
    first_name: str | None
    last_name: str | None
    email: str | None


class AdminKycOut(APIModel):
    aadhaar_masked: str
    front_url: str  # private, expiring (300 s)
    back_url: str


class AdminArtistDetail(ArtistProfileOut):
    owner: ArtistOwner
    kyc: AdminKycOut | None  # type: ignore[assignment]  # admin shape deliberately replaces {aadhaar_last4}


class RevealOut(APIModel):
    aadhaar_number: str


class AdminArtistSummary(APIModel):
    id: uuid.UUID
    status: ArtistStatus
    business_name: str
    city: str
    photo_url: str | None
    categories: list[str]
    service_count: int
    photo_count: int
    submitted_at: datetime | None
    reviewed_at: datetime | None  # set on a pending profile: approved or rejected before, so this is a re-review


class AdminArtistPage(APIModel):
    items: list[AdminArtistSummary]
    next_cursor: str | None


class NamedRef(APIModel):
    id: int
    name: str


class AdminCustomServiceOut(APIModel):
    id: uuid.UUID
    artist_id: uuid.UUID
    business_name: str
    category: NamedRef | None  # None for pre-#6 rows, which point straight at a top-level category
    subcategory: NamedRef
    name: str
    price_paise: int
    duration_minutes: int
    pricing_unit: PricingUnit
    quantity_unit: QuantityUnit | None
    min_quantity: int
    duration_per_unit: bool  # booked time = duration_minutes x quantity when true
    description: str | None
    included_items: list[str]
    addons: list[AddonOut]
    status: ArtistServiceStatus
    rejection_reason: str | None
    created_at: datetime


class AdminCustomServicePage(APIModel):
    items: list[AdminCustomServiceOut]
    next_cursor: str | None


class HourBlock(APIModel):
    """One working stretch of a day: IST whole hours, opening before it closes (24 = midnight)."""

    open_hour: int = Field(ge=0, le=23)
    close_hour: int = Field(ge=1, le=24)

    @model_validator(mode="after")
    def _closes_after_opening(self) -> "HourBlock":
        if self.close_hour <= self.open_hour:
            raise ValueError("close_hour must be after open_hour")
        return self


class WorkingHourIn(APIModel):
    """One weekday as sent: its `blocks`. Older clients send one `open_hour`/`close_hour` pair instead, which is
    read as a single block; when both come, `blocks` wins. Closed days still carry their blocks."""

    weekday: int = Field(ge=0, le=WEEKDAYS - 1)  # 0 = Monday
    is_open: bool
    blocks: list[HourBlock] = Field(min_length=1, max_length=MAX_HOUR_BLOCKS)

    @model_validator(mode="before")
    @classmethod
    def _single_block_shape(cls, data: Any) -> Any:
        if not isinstance(data, dict) or ("open_hour" not in data and "close_hour" not in data):
            return data
        legacy = {"open_hour": data.get("open_hour"), "close_hour": data.get("close_hour")}
        rest = {k: v for k, v in data.items() if k not in ("open_hour", "close_hour")}
        if rest.get("blocks") is None:
            rest["blocks"] = [legacy]
        return rest


class WorkingHour(APIModel):
    """One weekday as read back: its blocks in time order. `open_hour`/`close_hour` repeat the first block for
    clients that predate multiple blocks. Closed days keep their blocks, so reopening one restores them."""

    weekday: int  # 0 = Monday
    is_open: bool
    open_hour: int  # the first block's
    close_hour: int
    blocks: list[HourBlock]


TravelRadius = Annotated[int, Field(ge=MIN_TRAVEL_RADIUS_KM, le=MAX_TRAVEL_RADIUS_KM)]


class ScheduleIn(APIModel):
    hours: list[WorkingHourIn] = Field(min_length=WEEKDAYS, max_length=WEEKDAYS)
    travel_radius_km: TravelRadius | None = None  # display only; null (or left out) clears it

    @model_validator(mode="after")
    def _every_weekday_once(self) -> "ScheduleIn":
        if {h.weekday for h in self.hours} != set(range(WEEKDAYS)):
            raise ValueError("hours needs each weekday 0-6 exactly once")
        return self


class ScheduleOut(APIModel):
    hours: list[WorkingHour]  # 7 items, by weekday
    days_off: list[date]  # today (IST) onward, ascending
    travel_radius_km: int | None
