/** Strava's sign-in redirect is caught by the auth browser; keep the router from treating it as a page. */
export function redirectSystemPath({ path }: { path: string; initial: boolean }) {
  if (path.includes('strava-auth')) return '/settings';
  return path;
}
