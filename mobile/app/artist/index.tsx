import { Redirect } from 'expo-router';
import { useArtistProfile } from '../../src/hooks/artist-onboarding/artist-onboarding';
import { useArtistFlow } from '../../src/context/artist-onboarding/flow-context';
import { artistHref, artistStage } from '../../src/utils/artist-onboarding/routing';
import type { Href } from 'expo-router';

// `/artist` hub: forwards to the one area the artist layout is showing (same rule as its guards).
export default function ArtistIndex() {
  const { data } = useArtistProfile();
  const { editing, returnTo } = useArtistFlow();
  if (data === undefined) return null; // the layout only mounts the stack once the profile has loaded
  // A live artist who cancelled Edit profile lands back on Me, where they started.
  const href = returnTo && artistStage(data, editing) === 'live' ? returnTo : artistHref(data, editing);
  return <Redirect href={href as Href} />;
}
