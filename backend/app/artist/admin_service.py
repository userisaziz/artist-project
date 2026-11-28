"""Admin review of submitted artist profiles: the queue, one profile, approve / reject, and the Aadhaar reveal."""

import uuid

from sqlalchemy.ext.asyncio import AsyncSession

from app.artist.models import AadhaarReveal, ArtistProfile
from app.artist.repository import ArtistRepository
from app.core.audit import audit
from app.core.crypto import decrypt_aadhaar
from app.core.exceptions import ConflictError, NotFoundError
from app.notification import service as notification_service
from app.shared.clock import Clock
from app.shared.enums import ArtistStatus
from app.upload.service import ImageStorage
from app.user.models import User
from app.user.repository import UserRepository

PHOTO_REMOVED_TITLE = "A portfolio photo was removed"
PHOTO_REMOVED_BODY = "We took down one of your portfolio photos because it didn't meet our guidelines."
PORTFOLIO_LINK = "/artist/portfolio"


class AdminArtistService:
    def __init__(self, session: AsyncSession, clock: Clock, storage: ImageStorage):
        self.session = session
        self.clock = clock
        self.storage = storage
        self.artists = ArtistRepository(session)
        self.users = UserRepository(session)

    async def list(
        self, status: ArtistStatus, limit: int, cursor: str | None
    ) -> tuple[list[ArtistProfile], str | None]:
        """Oldest submission first; keyset paging on (submitted_at, id) so new submissions never shift pages."""
        return await self.artists.page_by_status(status, limit, cursor)

    async def get(self, artist_id: uuid.UUID) -> tuple[ArtistProfile, User]:
        profile = await self.artists.get(artist_id)
        if profile is None or profile.status == ArtistStatus.draft:  # drafts aren't the admin's business yet
            raise NotFoundError("Artist not found")
        owner = await self.users.get(profile.user_id)
        if owner is None:  # the FK makes this impossible; fail loudly rather than return half a record
            raise NotFoundError("Artist not found")
        return profile, owner

    async def _decide(
        self, admin: User, artist_id: uuid.UUID, status: ArtistStatus, reason: str | None
    ) -> tuple[ArtistProfile, User]:
        profile, owner = await self.get(artist_id)
        if profile.status != ArtistStatus.pending:
            raise ConflictError(f"Profile is {profile.status.value}, not pending")
        profile.status = status
        profile.rejection_reason = reason
        profile.reviewed_at = self.clock.now()
        profile.reviewed_by = admin.id
        await self.session.flush()
        return profile, owner

    async def approve(self, admin: User, artist_id: uuid.UUID) -> tuple[ArtistProfile, User]:
        return await self._decide(admin, artist_id, ArtistStatus.approved, None)

    async def reject(self, admin: User, artist_id: uuid.UUID, reason: str) -> tuple[ArtistProfile, User]:
        return await self._decide(admin, artist_id, ArtistStatus.rejected, reason.strip())

    async def remove_photo(
        self, admin: User, artist_id: uuid.UUID, photo_id: uuid.UUID, reason: str | None
    ) -> tuple[ArtistProfile, User]:
        """Take one portfolio photo down (approved artists add them live, unreviewed): the artist is told why,
        and the file goes from storage once the removal is committed, so a failed change never loses it."""
        profile, owner = await self.get(artist_id)
        photo = next((p for p in profile.photos if p.id == photo_id), None)
        if photo is None:
            raise NotFoundError("Photo not found")
        key = photo.storage_key
        profile.photos.remove(photo)
        body = f"{PHOTO_REMOVED_BODY} Reason: {reason}" if reason else PHOTO_REMOVED_BODY
        await notification_service.notify(
            self.session, owner.id, "portfolio_photo_removed", PHOTO_REMOVED_TITLE, body, PORTFOLIO_LINK
        )
        await self.session.commit()
        await self.storage.delete(key)
        audit(
            "admin.portfolio_photo_removed",
            admin_id=str(admin.id),
            artist_id=str(profile.id),
            photo_id=str(photo_id),
            reason=reason,
        )
        return profile, owner

    async def reveal_aadhaar(self, admin: User, artist_id: uuid.UUID) -> str:
        """Decrypt one artist's Aadhaar number for an admin, leaving an audit row."""
        profile, _owner = await self.get(artist_id)
        if profile.kyc is None:
            raise NotFoundError("No Aadhaar on file")
        token = profile.kyc.aadhaar_encrypted
        self.artists.add(AadhaarReveal(artist_id=profile.id, admin_id=admin.id))
        # Commit now: get_db commits only after the response is sent, and the number must not leave unlogged.
        await self.session.commit()
        return decrypt_aadhaar(token)
