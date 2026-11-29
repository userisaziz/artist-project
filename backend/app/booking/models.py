"""A customer's booking request for one or more of an artist's services (its items), at one time."""

import uuid
from datetime import datetime

import sqlalchemy as sa
from sqlalchemy import Boolean, DateTime, Enum, ForeignKey, Integer, SmallInteger, String
from sqlalchemy.dialects.postgresql import JSONB, UUID, ExcludeConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.shared.enums import BookingStatus
from app.shared.models import Base, TimestampMixin

booking_status_enum = Enum(BookingStatus, name="booking_status", values_callable=lambda e: [m.value for m in e])

RESCHEDULE_ALL_OR_NONE = (
    "(reschedule_start_at IS NULL AND reschedule_end_at IS NULL AND reschedule_requested_at IS NULL "
    "AND reschedule_expires_at IS NULL) OR (reschedule_start_at IS NOT NULL AND reschedule_end_at IS NOT NULL "
    "AND reschedule_requested_at IS NOT NULL AND reschedule_expires_at IS NOT NULL)"
)


class Booking(Base, TimestampMixin):
    """Service name, duration and every money figure are copied in at request time:
    later edits to the service or to fee settings never change an existing booking.

    The services booked are its items (1..MAX_BOOKING_ITEMS). The service columns here summarise them for
    readers that predate items: service_id, quantity, quantity_unit and answers are the first item's,
    service_name is the first item's name plus " + N more", duration_minutes is the items' total."""

    __tablename__ = "booking"
    __mapper_args__ = {"eager_defaults": True}

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, server_default=sa.text("gen_random_uuid()")
    )
    code: Mapped[str] = mapped_column(String(12), unique=True, nullable=False)  # human id, e.g. BK-7F3K2Q
    customer_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("user_account.id"), nullable=False, index=True
    )
    artist_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("artist_profile.id"), nullable=False, index=True
    )
    service_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("artist_service_item.id", ondelete="SET NULL")
    )
    service_name: Mapped[str] = mapped_column(String(120), nullable=False)
    duration_minutes: Mapped[int] = mapped_column(Integer, nullable=False)
    start_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    end_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    address: Mapped[str] = mapped_column(String(300), nullable=False)
    note: Mapped[str | None] = mapped_column(String(500))
    # Guests for a per-person service (the price is per guest); 1 for a package.
    quantity: Mapped[int] = mapped_column(Integer, nullable=False, default=1, server_default="1")
    quantity_unit: Mapped[str | None] = mapped_column(String(10))  # the service's unit when booked per unit
    # The customer's answers to the subcategory's booking fields, with their labels as asked (app.catalog.fields).
    answers: Mapped[list[dict]] = mapped_column(JSONB, nullable=False, default=list, server_default=sa.text("'[]'"))
    status: Mapped[BookingStatus] = mapped_column(
        booking_status_enum,
        default=BookingStatus.requested,
        server_default=sa.text("'requested'"),
        nullable=False,
        index=True,
    )
    subtotal_paise: Mapped[int] = mapped_column(Integer, nullable=False)
    platform_fee_paise: Mapped[int] = mapped_column(Integer, nullable=False)
    total_paise: Mapped[int] = mapped_column(Integer, nullable=False)
    deposit_paise: Mapped[int] = mapped_column(Integer, nullable=False)
    commission_paise: Mapped[int] = mapped_column(Integer, nullable=False)
    # The services booked, in the order the customer picked them.
    items: Mapped[list["BookingItem"]] = relationship(
        lazy="selectin", order_by="BookingItem.sort_order", cascade="all, delete-orphan"
    )
    # Every item's picked add-ons, copied at request time, in item order (sort_order runs across the booking);
    # their lines are already inside subtotal_paise.
    addons: Mapped[list["BookingAddon"]] = relationship(
        lazy="selectin", order_by="BookingAddon.sort_order", cascade="all, delete-orphan"
    )
    deposit_paid_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    payment_provider: Mapped[str] = mapped_column(String(20), nullable=False)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    responded_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    cancelled_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    cancelled_by: Mapped[str | None] = mapped_column(String(10))  # customer | artist | admin
    decline_reason: Mapped[str | None] = mapped_column(String(500))
    cancel_reason: Mapped[str | None] = mapped_column(String(500))
    refund_due: Mapped[bool | None] = mapped_column(Boolean)
    # A customer's pending ask to move the booking: the range it would move to, and the artist's answer deadline.
    # The booking keeps start_at/end_at until the artist accepts; the asked-for range is held meanwhile.
    reschedule_start_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    reschedule_end_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    reschedule_requested_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    reschedule_expires_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    reschedule_declined_reason: Mapped[str | None] = mapped_column(String(500))  # the artist's last decline
    # Once-only notices sent by the maintenance job (app.booking.jobs).
    expiry_notified_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))  # both sides told it lapsed
    reminder_sent_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))  # day-before reminder

    __table_args__ = (
        sa.Index("ix_booking_artist_start", "artist_id", "start_at"),
        # Completed bookings per artist: the admin directory's count and value subqueries.
        sa.Index(
            "ix_booking_artist_completed",
            "artist_id",
            "completed_at",
            postgresql_include=["total_paise"],
            postgresql_where=sa.text("status = 'completed'"),
        ),
        sa.CheckConstraint(
            "subtotal_paise >= 0 AND platform_fee_paise >= 0 AND total_paise >= 0 "
            "AND deposit_paise >= 0 AND commission_paise >= 0",
            name="money_non_negative",
        ),
        sa.CheckConstraint("end_at > start_at", name="end_after_start"),
        sa.CheckConstraint("quantity >= 1", name="quantity_positive"),
        sa.CheckConstraint(RESCHEDULE_ALL_OR_NONE, name="reschedule_all_or_none"),
        # The database itself refuses two slot-holding bookings that overlap for one artist, whatever
        # code path writes them (the service also checks first, under the artist row lock).
        ExcludeConstraint(
            ("artist_id", "="),
            (sa.text("tstzrange(start_at, end_at)"), "&&"),
            using="gist",
            where=sa.text("status IN ('requested', 'confirmed')"),
            name="ex_booking_no_overlap",
        ),
    )

    @property
    def balance_paise(self) -> int:
        return self.total_paise - self.deposit_paise

    @property
    def artist_earning_paise(self) -> int:
        return self.subtotal_paise - self.commission_paise


class BookingItem(Base):
    """One service on a booking: name, duration and price copied from the service, so later edits never change it.
    line_paise is the unit price times quantity plus this item's add-on lines."""

    __tablename__ = "booking_item"
    __mapper_args__ = {"eager_defaults": True}

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, server_default=sa.text("gen_random_uuid()")
    )
    booking_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("booking.id", ondelete="CASCADE"), nullable=False, index=True
    )
    service_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("artist_service_item.id", ondelete="SET NULL"), index=True
    )
    service_name: Mapped[str] = mapped_column(String(120), nullable=False)
    duration_minutes: Mapped[int] = mapped_column(Integer, nullable=False)
    unit_price_paise: Mapped[int] = mapped_column(Integer, nullable=False)
    quantity: Mapped[int] = mapped_column(Integer, nullable=False)
    quantity_unit: Mapped[str | None] = mapped_column(String(10))
    line_paise: Mapped[int] = mapped_column(Integer, nullable=False)
    # The customer's answers to this service's booking fields, with their labels as asked (app.catalog.fields).
    answers: Mapped[list[dict]] = mapped_column(JSONB, nullable=False, default=list, server_default=sa.text("'[]'"))
    sort_order: Mapped[int] = mapped_column(Integer, nullable=False)
    # This item's share of Booking.addons: the same rows (the booking owns them and their deletion).
    addons: Mapped[list["BookingAddon"]] = relationship(lazy="selectin", order_by="BookingAddon.sort_order")

    __table_args__ = (
        sa.CheckConstraint("duration_minutes > 0", name="duration_positive"),
        sa.CheckConstraint("unit_price_paise >= 0", name="unit_price_non_negative"),
        sa.CheckConstraint("quantity >= 1", name="quantity_positive"),
        # The add-on lines live in booking_addon, so only the units part of the line is checkable here.
        sa.CheckConstraint("line_paise >= unit_price_paise * quantity", name="line_covers_units"),
    )


class BookingAddon(Base):
    """One picked add-on on a booking item: name and price copied from the service, so later edits never reprice it.
    Belongs to the booking (which writes it) and to one of its items."""

    __tablename__ = "booking_addon"
    __mapper_args__ = {"eager_defaults": True}

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, server_default=sa.text("gen_random_uuid()")
    )
    booking_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("booking.id", ondelete="CASCADE"), nullable=False, index=True
    )
    booking_item_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("booking_item.id", ondelete="CASCADE"), nullable=False, index=True
    )
    addon_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("artist_service_addon.id", ondelete="SET NULL"), index=True
    )
    name: Mapped[str] = mapped_column(String(80), nullable=False)
    unit_price_paise: Mapped[int] = mapped_column(Integer, nullable=False)
    per_person: Mapped[bool] = mapped_column(Boolean, nullable=False)
    guests: Mapped[int] = mapped_column(SmallInteger, nullable=False)
    line_paise: Mapped[int] = mapped_column(Integer, nullable=False)
    sort_order: Mapped[int] = mapped_column(Integer, default=0, nullable=False)

    __table_args__ = (
        sa.CheckConstraint("unit_price_paise > 0", name="unit_price_positive"),
        sa.CheckConstraint("guests >= 1", name="guests_positive"),
        sa.CheckConstraint("line_paise = unit_price_paise * guests", name="line_is_unit_times_guests"),
    )
