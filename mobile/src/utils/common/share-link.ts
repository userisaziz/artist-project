import Constants from 'expo-constants';
import { brand } from '../../core/brand/brand';

const FALLBACK_SCHEME = 'artcircle'; // app.json "scheme"

function scheme(): string {
  const configured = Constants.expoConfig?.scheme;
  const first = Array.isArray(configured) ? configured[0] : configured;
  return first || FALLBACK_SCHEME;
}

/** A link into the app for `path` ("/customer/artist/a1"), e.g. artcircle://customer/artist/a1. The app has no web
 *  address yet, so this deep link opens the installed app for people who have it. */
export function appLink(path: string): string {
  return `${scheme()}://${path.replace(/^\/+/, '')}`;
}

/** The text shared for something in the app: what it is, the brand, and the link. */
export function shareMessage(title: string, path: string): string {
  return `${title} on ${brand.name}\n${appLink(path)}`;
}
