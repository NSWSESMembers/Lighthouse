/*
  The "Fetch" windows under Current Warnings: one feed's warnings, fetched as
  the window opens; tick the ones that apply and Insert.
*/

import ko from 'knockout';
import { source } from '../../iapgenerator/viewmodels/WarningsGeneratorVM.js';
import { fetchHazardWatchWarnings } from '../../../shared/warnings/hazardWatch.js';
import { BOM_WARNINGS_URL, fetchBomWarnings } from '../../../shared/warnings/bom.js';
import { BOM_HEADING, HAZARDS_HEADING } from '../lib/warnings.js';

/** @returns {object}  the HazardsNearMe feed, as a source the window can list */
export const hazardSource = (deps) =>
  source({
    name: HAZARDS_HEADING,
    description: 'Active NSW SES warnings.',
    fetch: () => fetchHazardWatchWarnings({ apiHost: deps.params?.host, sendMessage: deps.sendMessage }),
    linkText: (w) => (w.level ? `${w.level}: ${w.title}` : w.title),
  });

export const bomSource = (deps) =>
  source({
    name: BOM_HEADING,
    description: 'Warnings for NSW and the ACT.',
    fetch: async () => {
      // First, while this is still the click: Chrome only asks from one.
      if (!(await deps.requestPermission(BOM_WARNINGS_URL))) {
        throw new Error(
          'Chrome hasn’t let Lighthouse read bom.gov.au. Reload Lighthouse in chrome://extensions, then fetch again and choose Allow.',
        );
      }
      return fetchBomWarnings({ fetchImpl: deps.fetchImpl });
    },
    linkText: (w) => w.title,
  });

// The warnings in the Bureau's box are its links to the Bureau: their addresses are what was ticked.
const fromBureau = (url) => /^https:\/\/www\.bom\.gov\.au\//.test(url || '');
const parse = (html) => new DOMParser().parseFromString(html || '', 'text/html');

/** @returns {string[]}  the addresses of the warnings listed in the rich text */
export const linkedWarnings = (html) =>
  [...parse(html).querySelectorAll('a')].map((a) => a.getAttribute('href')).filter(fromBureau);

/**
 * Makes the Bureau's links in the rich text match the ticked warnings: listed
 * ones take the feed's current title, unticked ones go, new ones are added.
 * Anything typed, and links elsewhere, stay.
 */
export function syncLinks(html, links) {
  const doc = parse(html);
  const wanted = new Map(links.map((link) => [link.url, link.title]));
  const there = new Set();
  doc.querySelectorAll('a').forEach((a) => {
    const url = a.getAttribute('href');
    there.add(url);
    if (wanted.has(url)) {
      // Left alone when the same, so any colour on it stays.
      if (a.textContent.trim() !== wanted.get(url)) a.textContent = wanted.get(url);
      return;
    }
    const item = a.closest('li');
    if (fromBureau(url) && item && item.textContent.trim() === a.textContent.trim()) item.remove();
  });
  const fresh = links.filter((link) => !there.has(link.url));
  if (fresh.length) {
    let list = doc.body.lastElementChild?.tagName === 'UL' ? doc.body.lastElementChild : null;
    if (!list) doc.body.append((list = doc.createElement('ul')));
    fresh.forEach(({ url, title }) => {
      const link = Object.assign(doc.createElement('a'), { textContent: title });
      link.setAttribute('href', url);
      const item = doc.createElement('li');
      item.append(link);
      list.append(item);
    });
  }
  doc.body.querySelectorAll('ul, ol').forEach((list) => !list.children.length && list.remove());
  return doc.body.innerHTML;
}

/**
 * @param {object} opts
 * @param {object} opts.feed  from hazardSource() or bomSource()
 * @param {string[]} [opts.chosen]  addresses to start ticked: what was chosen before
 * @param {(warnings: object[]) => void} opts.insert
 * @param {() => void} opts.close
 */
export function warningsDialog({ feed, chosen = [], insert, close }) {
  const selected = () => feed.items().filter((w) => w.selected());
  const count = ko.pureComputed(() => selected().length);
  // Ticks are followed by address alone, as a warning's title changes while it runs.
  const ticked = new Set(chosen);
  feed.items.subscribe(
    (old) => old.forEach((w) => (w.selected() ? ticked.add(w.url) : ticked.delete(w.url))),
    null,
    'beforeChange',
  );
  const tick = (items) => items.forEach((w) => ticked.has(w.url) && w.selected(true));
  feed.items.subscribe(tick);
  return {
    feed,
    // Opening the window is still the click Chrome needs to ask about bom.gov.au.
    fetched: feed.fetch(),
    // Unticking everything chosen before is a change to insert too.
    nothing: ko.pureComputed(() => !count() && !chosen.length),
    insertText: ko.pureComputed(() => (count() ? `Insert ${count()}` : 'Insert')),
    close,
    insert: () => {
      insert(selected());
      close();
    },
  };
}
