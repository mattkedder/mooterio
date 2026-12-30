import { t } from '../i18n';
/** "mooterio - Morning ride.png": the ride's title, minus characters Android does not allow in file names. */
export function imageFileName(title: string): string {
  const name = title
    .replace(/[\\/:*?"<>|%#\u0000-\u001f]+/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/[. ]+$/, '')
    .trim();
  return `mooterio - ${name || t('Ride')}.png`;
}

/**
 * Android leaves ! ' ~ ( ) * unescaped in file addresses, and then cannot tell from
 * such an address that the file is a PNG. Escaped, they still end up in the name.
 */
export const safeUri = (uri: string) =>
  uri.replace(/[!'~()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
