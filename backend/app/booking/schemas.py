"""Booking contracts for customers, artists and admins. Money is integer paise; times are UTC ISO strings."""

import uuid
from datetime import date, datetime
from typing import Any, Self

from pydantic import AwareDatetime, Field, field_validator, model_validator

from app.artist.constants import MAX_QUANTITY, QuantityUnit
from app.booking.constants import MAX_ADDON_GUESTS, MAX_BOOKING_ADDONS, MAX_BOOKING_ITEMS
from app.catalog.fields import FieldAnswer
from app.shared.enums import BookingStatus, ReviewStatus
from app.shared.schemas import APIModel


class BookingAddonIn(APIModel):
    addon_id: uuid.UUID
    guests: int = Field(default=1, ge=1, le=MAX_ADDON_GUESTS)  # only per-person add-ons take more than 1


class BookingAddonOut(APIModel):
    name: str
    unit_price_paise: int
    per_person: bool
    guests: int
    line_paise: int  # unit price x guests; already counted in subtotal_paise


class BookingItemIn(APIModel):
    """One of the artist's services in a booking, with its own quantity, add-ons and answers."""

    service_id: uuid.UUID
    quantity: int = Field(default=1, ge=1, le=MAX_QUANTITY)  # units, for a per-unit service (people, pieces…)
    addons: list[BookingAddonIn] = Field(default_factory=list, max_length=MAX_BOOKING_ADDONS)
    answers: dict[str, Any] = Field(default_factory=dict)  # the service's booking fields, by key


class BookingIn(APIModel):
    """Either `items` (one or more services), or the single-service shape: `service_id` with `quantity`, `addons`
    and `answers` at the top level. The single-service shape is read as one item, so `items` is always set after
    validation."""

    artist_id: uuid.UUID
    start_at: datetime
    address: str = Field(min_length=1, max_length=300)
    note: str | None = Field(default=None, max_length=500)
    items: list[BookingItemIn] | None = Field(default=None, min_length=1, max_length=MAX_BOOKING_ITEMS)
    service_id: uuid.UUID | None = None
    addons: list[BookingAddonIn] = Field(default_factory=list, max_length=MAX_BOOKING_ADDONS)
    quantity: int = Field(default=1, ge=1, le=MAX_QUANTITY)
    answers: dict[str, Any] = Field(default_factory=dict)

    @model_validator(mode="after")
    def _one_shape(self) -> Self:
        if self.items is None:
            if self.service_id is None:
                raise ValueError("Pick a service")
            self.items = [
                BookingItemIn(
                    service_id=self.service_id, quantity=self.quantity, addons=self.addons, answers=self.answers
                )
            ]
            return self
        # Top-level service details next to items would be silently dropped, so they are refused.
        if self.service_id is not None or self.addons or self.answers or self.quantity != 1:
            raise ValueError("Send either items or service_id, not both")
        if len({i.service_id for i in self.items}) != len(self.items):
            raise ValueError("Pick each service once")
        return self

    @property
    def booked_items(self) -> list[BookingItemIn]:
        """The services asked for, in order (always at least one once validated)."""
        return self.items or []

    @field_validator("address")
    @classmethod
    def _address_not_blank(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Enter the address for the appointment")
        return value

    @field_validator("note")
    @classmethod
    def _blank_note_is_none(cls, value: str | None) -> str | None:
        return (value or "").strip() or None


class ReasonIn(APIModel):
    """Optional reason: customer cancel, artist decline."""

    reason: str | None = Field(default=None, max_length=500)


class RescheduleIn(APIModel):
    """A new start for a confirmed booking; it must be one of the artist's offered slots."""

    start_at: AwareDatetime


class RescheduleOut(APIModel):
    """A pending ask to move the booking; the booking keeps its own times until the artist accepts."""

    start_at: datetime
    end_at: datetime
    expires_at: datetime
    requested_at: datetime


class BookingArtist(APIModel):
    id: uuid.UUID
    business_name: str
    photo_url: str | None
    city: str


class BookingCustomer(APIModel):
    id: uuid.UUID
    first_name: str | None
    last_name: str | None
    avatar_url: str | None  # the customer's profile photo, when they have one


class AdminBookingCustomer(BookingCustomer):
    phone: str


class BookingReview(APIModel):
    id: uuid.UUID
    rating: int
    status: ReviewStatus


class BookingItemOut(APIModel):
    id: uuid.UUID
    service_id: uuid.UUID | None  # None once that service is deleted
    service_name: str
    duration_minutes: int
    unit_price_paise: int
    quantity: int
    quantity_unit: QuantityUnit | None
    addons: list[BookingAddonOut]
    answers: list[FieldAnswer]  # the customer's answers to this service's booking fields, as asked
    line_paise: int  # unit price x quantity plus this item's add-on lines


class BookingOut(APIModel):
    id: uuid.UUID
    code: str
    status: BookingStatus
    start_at: datetime
    end_at: datetime
    address: str
    note: str | None
    items: list[BookingItemOut]  # the services booked (at least one), in the order picked
    # Summary of `items`, for single-service readers:
    service_id: uuid.UUID | None  # the first item's service; None once that service is deleted
    service_name: str  # the first item's name, plus " + N more" when there are more items
    duration_minutes: int  # all items together
    quantity: int  # the first item's units for a per-unit service (people, pieces…), else 1
    quantity_unit: QuantityUnit | None  # what `quantity` counts, for a per-unit service
    answers: list[FieldAnswer]  # the first item's answers to its booking fields, as asked
    artist: BookingArtist
    customer: BookingCustomer
    subtotal_paise: int
    platform_fee_paise: int
    total_paise: int
    deposit_paise: int
    balance_paise: int
    commission_paise: int | None  # None when shown to the customer
    artist_earning_paise: int | None
    addons: list[BookingAddonOut]  # every item's add-ons, in item order
    deposit_paid_at: datetime | None
    expires_at: datetime
    responded_at: datetime | None
    cancelled_at: datetime | None
    completed_at: datetime | None
    decline_reason: str | None
    cancel_reason: str | None
    cancelled_by: str | None
    refund_due: bool | None
    created_at: datetime
    review: BookingReview | None
    can_review: bool  # completed, within the review window, not reviewed yet
    reschedule: RescheduleOut | None  # the customer's pending ask to move it
    reschedule_declined_reason: str | None  # the artist's reason for declining the last ask


class AdminBookingOut(BookingOut):
    customer: AdminBookingCustomer


class BookingPage(APIModel):
    items: list[BookingOut]
    next_cursor: str | None


class AdminBookingPage(APIModel):
    items: list[AdminBookingOut]
    next_cursor: str | None


class MonthEarnings(APIModel):
    month: str  # "YYYY-MM", IST
    bookings: int
    earnings_paise: int


class ArtistDashboard(APIModel):
    requests: int
    requests_expiring_soon: int  # requests that lapse within the next few hours
    reschedules_pending: int  # customers waiting on an answer to a new time
    enquiries_open: int  # custom-quote enquiries with no quote sent yet
    upcoming: int
    upcoming_this_week: int
    completed_this_month: int
    earnings_this_month_paise: int
    completed_last_month: int
    earnings_last_month_paise: int
    rating: float | None  # average over public reviews, one decimal; None until the first review
    review_count: int
    trend: list[MonthEarnings]  # the last six IST months, oldest first, empty months included
    today: list[BookingOut]


class ArtistEarnings(APIModel):
    months: list[MonthEarnings]  # newest first, months with nothing included


class WeekCount(APIModel):
    week_start: date
    count: int


class AdminOverview(APIModel):
    """Booking figures cover the chosen period (and city); `_previous` is the same-length period before it."""

    period_days: int
    gross_paise: int
    gross_paise_previous: int
    bookings: int
    bookings_previous: int
    completed: int
    cancelled: int
    new_artists: int  # approved during the period
    awaiting_artist: int
    pending_artists: int
    pending_custom_services: int
    flagged_reviews: int  # flagged, or auto-hidden with no moderator decision yet
    bookings_by_week: list[WeekCount]
    cities: list[str]  # every city with an approved artist, for the city filter
