/*
  The only markup a plan may hold. Everything typed, pasted or loaded from a
  saved draft goes through sanitise() before it is stored or shown.
*/

const ALLOWED = ['B', 'STRONG', 'I', 'EM', 'U', 'UL', 'OL', 'LI', 'P', 'DIV', 'BR', 'A'];
const WEB_ADDRESS = /^https?:\/\//i;

export function escapeHtml(text) {
  return String(text).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

/** The two text colours the SITREP Generator's boxes may hold. */
export const TEXT_COLOURS = { red: '#c00000', black: '#000000' };

/**
 * Keeps basic formatting and web links, drops every other element and attribute.
 * With `colour`, red and black text too.
 */
export function sanitise(html, { colour = false } = {}) {
  // DOMParser builds an inert document: nothing in it runs or loads.
  const doc = new DOMParser().parseFromString(String(html || ''), 'text/html');
  doc.querySelectorAll('script, style, template').forEach((el) => el.remove());
  [...doc.body.querySelectorAll('*')].reverse().forEach((el) => {
    const href = el.getAttribute('href') || '';
    const tint = (el.getAttribute('color') || '').toLowerCase();
    if (colour && el.tagName === 'FONT' && Object.values(TEXT_COLOURS).includes(tint)) {
      [...el.attributes].forEach((a) => el.removeAttribute(a.name));
      el.setAttribute('color', tint);
      return;
    }
    if (!ALLOWED.includes(el.tagName) || (el.tagName === 'A' && !WEB_ADDRESS.test(href))) {
      el.replaceWith(...el.childNodes);
      return;
    }
    [...el.attributes].forEach((a) => el.removeAttribute(a.name));
    if (el.tagName !== 'A') return;
    el.setAttribute('href', href);
    // Following one must not leave the page and the unsaved plan.
    el.setAttribute('target', '_blank');
    el.setAttribute('rel', 'noopener noreferrer');
  });
  const empty = !doc.body.textContent.trim() && !doc.body.querySelector('li');
  return empty ? '' : doc.body.innerHTML;
}

/**
 * How an HQ is named in "the … Incident Controller". Zones have Zone in their
 * name already; anything else is a unit. A cluster is neither, so loses both.
 */
export function hqTitle(name) {
  if (/\bcluster\b/i.test(name)) return name.replace(/\b(unit|zone)\b/gi, '').replace(/\s+/g, ' ').trim();
  return /\b(zone|unit|headquarters|hq)\b/i.test(name) ? name : `${name} Unit`;
}

/** `{location}` is the Event location; `{hq}` is that HQ with its type. */
export function fillLocation(html, location) {
  return String(html || '')
    .replace(/\{location\}/g, () => escapeHtml(location || 'the event location'))
    .replace(/\{hq\}/g, () => escapeHtml(location ? hqTitle(location) : 'SES'));
}
