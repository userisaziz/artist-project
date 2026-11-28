"""Booking lifecycle steps for the maintenance job (scripts/maintenance.py). Each is idempotent and safe to run
every few minutes: a column on the booking records what was sent, so nothing is sent twice, and a missed run
only delays a notice. Each returns how many bookings it handled; the caller commits."""

from datetime import datetime

from sqlalchemy.ext.asyncio import AsyncSession

from app.booking import notices
from app.booking.constants import AUTO_COMPLETE_AFTER, JOB_BATCH, REMINDER_LEAD
from app.booking.models import Booking
from app.booking.repository import BookingRepository
from app.booking.service import mark_completed
from app.shared.enums import BookingStatus


async def notify_expired(session: AsyncSession, now: datetime) -> int:
    """Expire requests past their answer window (as every read does) and tell both sides, once per booking,
    including requests a read already expired."""
    repo = BookingRepository(session)
    await repo.expire_overdue(now)
    due = await repo.locked_batch(
        JOB_BATCH, Booking.status == BookingStatus.expired, Booking.expiry_notified_at.is_(None)
    )
    for booking in due:
        await notices.expired(session, booking)
        booking.expiry_notified_at = now
    return len(due)


async def send_reminders(session: AsyncSession, now: datetime) -> int:
    """Remind both sides once a confirmed booking starts within REMINDER_LEAD (again after it moves)."""
    due = await BookingRepository(session).locked_batch(
        JOB_BATCH,
        Booking.status == BookingStatus.confirmed,
        Booking.reminder_sent_at.is_(None),
        Booking.start_at > now,
        Booking.start_at <= now + REMINDER_LEAD,
    )
    for booking in due:
        await notices.reminder(session, booking)
        booking.reminder_sent_at = now
    return len(due)


async def complete_finished(session: AsyncSession, now: datetime) -> int:
    """Complete confirmed bookings AUTO_COMPLETE_AFTER past their end that the artist never marked done, the
    same as their own "complete", so reviews open and earnings count; the customer is asked for a review."""
    due = await BookingRepository(session).locked_batch(
        JOB_BATCH, Booking.status == BookingStatus.confirmed, Booking.end_at <= now - AUTO_COMPLETE_AFTER
    )
    for booking in due:
        mark_completed(booking, now)
        await notices.completed(session, booking)
    return len(due)
