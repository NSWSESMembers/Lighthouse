/*
  Bureau of Meteorology warnings for NSW and the ACT, from its RSS feed. The
  feed sends no CORS header, so the page needs the host permission
  (optional_host_permissions, see ../optionalHostPermission.js).
*/

export const BOM_WARNINGS_URL = 'https://www.bom.gov.au/fwo/IDZ00054.warnings_nsw.xml';

/** "26/14:57 EDT Minor Flood Warning …" without the issue time. */
export const bomTitle = (title) =>
  String(title || '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^\d{1,2}\/\d{1,2}:\d{2}\s+[A-Z]{3,4}\s+/, '');

/** @returns {{title: string, url: string}[]}  in the feed's order */
export function parseBomWarnings(xml) {
  const doc = new DOMParser().parseFromString(xml, 'text/xml');
  if (!doc.querySelector('channel')) throw new Error('The Bureau didn’t send its warnings feed');
  const text = (item, tag) => item.querySelector(tag)?.textContent.trim() || '';
  return [...doc.querySelectorAll('item')]
    .map((item) => ({
      title: bomTitle(text(item, 'title')),
      url: text(item, 'link').replace(/^http:/, 'https:'),
    }))
    .filter((w) => w.title && w.url.startsWith('https:'));
}

export async function fetchBomWarnings({ fetchImpl = fetch } = {}) {
  const response = await fetchImpl(BOM_WARNINGS_URL, { credentials: 'omit', cache: 'no-store' });
  if (!response.ok) throw new Error(`The Bureau’s feed answered ${response.status}`);
  return parseBomWarnings(await response.text());
}
