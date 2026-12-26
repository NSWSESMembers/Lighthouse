/*
  The only markup a plan may hold. Everything typed, pasted or loaded from a
  saved draft goes through sanitise() before it is stored or shown.
*/

const ALLOWED = ['B', 'STRONG', 'I', 'EM', 'U', 'UL', 'OL', 'LI', 'P', 'DIV', 'BR'];

export function escapeHtml(text) {
  return String(text).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

/** Keeps basic formatting, drops every other element and all attributes. */
export function sanitise(html) {
  // DOMParser builds an inert document: nothing in it runs or loads.
  const doc = new DOMParser().parseFromString(String(html || ''), 'text/html');
  doc.querySelectorAll('script, style, template').forEach((el) => el.remove());
  [...doc.body.querySelectorAll('*')].reverse().forEach((el) => {
    if (!ALLOWED.includes(el.tagName)) el.replaceWith(...el.childNodes);
    else [...el.attributes].forEach((a) => el.removeAttribute(a.name));
  });
  const empty = !doc.body.textContent.trim() && !doc.body.querySelector('li');
  return empty ? '' : doc.body.innerHTML;
}

/**
 * How an HQ is named in "the … Incident Controller". Zones have Zone in their
 * name already; anything else is a unit.
 */
export function hqTitle(name) {
  return /\b(zone|unit|headquarters|hq)\b/i.test(name) ? name : `${name} Unit`;
}

/** `{location}` is the Event location; `{hq}` is that HQ with its type. */
export function fillLocation(html, location) {
  return String(html || '')
    .replace(/\{location\}/g, () => escapeHtml(location || 'the event location'))
    .replace(/\{hq\}/g, () => escapeHtml(location ? hqTitle(location) : 'SES'));
}
