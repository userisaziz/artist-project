/** The home tab of the side of the app a path belongs to: artist screens live under /artist, everything else is the customer's. */
export function roleHome(pathname: string): '/artist/home' | '/customer/home' {
  return pathname === '/artist' || pathname.startsWith('/artist/') ? '/artist/home' : '/customer/home';
}
