import { Share } from 'react-native';
import Constants from 'expo-constants';
import { errorMessage } from '../../core/api/error-message';
import { toast } from '../../core/toast/toast';
import { brand } from '../../core/brand/brand';

const FALLBACK_SCHEME = 'artcircle'; // app.json "scheme", for when the config isn't readable

/** The app's own URL scheme, from app.json. */
export function appScheme(): string {
  const scheme = Constants.expoConfig?.scheme;
  const first = Array.isArray(scheme) ? scheme[0] : scheme;
  return first || FALLBACK_SCHEME;
}

/** Opens the artist's storefront in the app: <scheme>://customer/artist/<id>. */
export function artistProfileLink(artistId: string, scheme: string = appScheme()): string {
  return `${scheme}://customer/artist/${encodeURIComponent(artistId)}`;
}

/** The system share sheet with the artist's business name and a link to their storefront; says so if it can't open. */
export async function shareArtistProfile(artistId: string, businessName: string): Promise<void> {
  const url = artistProfileLink(artistId);
  try {
    await Share.share({ title: businessName, message: `${businessName} on ${brand.name}: ${url}`, url });
  } catch (e) {
    toast('error', 'Couldn’t share your profile', errorMessage(e));
  }
}
