import type { ArtistProfile } from '../../types/artist-onboarding/artist-onboarding';

/** Which artist area to show. Drives both the artist layout guards and the `/artist` hub. */
export type ArtistStage = 'onboarding' | 'review' | 'live';
export type ResumeStep = 'intro' | 'location' | 'portfolio' | 'identity';
export const MAX_PHOTOS = 30; // backend artist_service.MAX_PHOTOS

export function artistStage(profile: ArtistProfile | null, editing: boolean): ArtistStage {
  if (!profile || profile.status === 'draft') return 'onboarding';
  // Editing an approved or rejected profile walks the onboarding steps; until the first save the status is untouched,
  // so cancelling puts the artist straight back.
  if ((profile.status === 'approved' || profile.status === 'rejected') && editing) return 'onboarding';
  if (profile.status === 'approved') return 'live';
  return 'review'; // pending, suspended by an admin, or rejected until they press "Edit and resubmit"
}

/** Spec §2.1: each Continue saves, so a returning artist resumes at the first step the server has no data for. */
export function resumeStep(profile: ArtistProfile | null): ResumeStep {
  if (!profile) return 'intro'; // the Profile step creates the row, so a saved row always has profile details
  if (profile.area_id === null || !profile.pincode) return 'location'; // an area from the list, not free text
  // Services and portfolio photos are optional (an approved artist adds them from Me). Portfolio is offered once, until
  // the artist has photos or has moved on to Identity.
  if (!profile.photos.length && !profile.kyc) return 'portfolio';
  return 'identity'; // with or without kyc on file: Identity is also where the artist submits
}

export function artistHref(profile: ArtistProfile | null, editing: boolean): string {
  switch (artistStage(profile, editing)) {
    case 'live':
      return '/artist/home';
    case 'review':
      return '/artist/in-review';
    case 'onboarding':
      return `/artist/onboarding/${editing ? 'profile' : resumeStep(profile)}`;
  }
}
