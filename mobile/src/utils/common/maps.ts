import { Linking, Platform } from 'react-native';
import { errorMessage } from '../../core/api/error-message';
import { toast } from '../../core/toast/toast';

/** The phone's maps app searching for an address: Apple Maps on iOS, the geo: intent (any maps app) on Android. */
export function directionsUrl(address: string, os: string = Platform.OS): string {
  const q = encodeURIComponent(address);
  if (os === 'ios') return `https://maps.apple.com/?q=${q}`;
  if (os === 'android') return `geo:0,0?q=${q}`;
  return webDirectionsUrl(address);
}

/** Works anywhere a browser does; the fallback when no app takes the native link. */
export function webDirectionsUrl(address: string): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`;
}

/** Opens directions to the address, falling back to the browser; says so when neither opens. */
export async function openDirections(address: string): Promise<void> {
  try {
    await Linking.openURL(directionsUrl(address));
  } catch {
    try {
      await Linking.openURL(webDirectionsUrl(address));
    } catch (e) {
      toast('error', 'Couldn’t open maps', errorMessage(e));
    }
  }
}
