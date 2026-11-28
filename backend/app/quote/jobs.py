"""Enquiry lifecycle step for the maintenance job (scripts/maintenance.py): idempotent, safe to run every few
minutes. The caller commits."""

from datetime import datetime

from sqlalchemy.ext.asyncio import AsyncSession

from app.booking import rules as booking_rules
from app.booking.constants import JOB_BATCH
from app.quote import notices
from app.quote.constants import EnquiryStatus
from app.quote.models import QuoteEnquiry
from app.quote.repository import QuoteRepository


async def notify_expired(session: AsyncSession, now: datetime) -> int:
    """Expire lapsed enquiries (as every read does) and tell both sides, once per enquiry, including ones a read
    already expired. Returns how many were told."""
    repo = QuoteRepository(session)
    await repo.expire_lapsed(booking_rules.ist_today(now))
    due = await repo.locked_batch(
        JOB_BATCH, QuoteEnquiry.status == EnquiryStatus.expired, QuoteEnquiry.expiry_notified_at.is_(None)
    )
    for enquiry in due:
        await notices.expired(session, enquiry)
        enquiry.expiry_notified_at = now
    return len(due)
