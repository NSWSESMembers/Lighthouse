/* eslint-disable @typescript-eslint/no-this-alias */
/*
  The "Generate" window on Current Warnings: it fetches the HazardWatch and
  Bureau warnings as it opens; tick the ones that apply, and Insert adds a link
  for each to the field. Nothing starts ticked.
*/

import ko from 'knockout';
import { fetchHazardWatchWarnings } from '../../../shared/warnings/hazardWatch.js';
import { BOM_WARNINGS_URL, fetchBomWarnings } from '../../../shared/warnings/bom.js';

/**
 * Adds links to the field, each under its source's heading: onto the list
 * already under that heading if there is one. Any already there are left out.
 * @param {string} html
 * @param {{heading: string, url: string, text: string}[]} links
 */
export function withLinks(html, links) {
  const doc = new DOMParser().parseFromString(html || '', 'text/html');
  const element = (tag, text) => Object.assign(doc.createElement(tag), { textContent: text || '' });
  const there = new Set([...doc.querySelectorAll('a')].map((a) => `${a.getAttribute('href')} ${a.textContent}`));
  const fresh = links.filter(({ url, text }) => !there.has(`${url} ${text}`));
  fresh.forEach(({ heading, url, text }) => {
    let list = [...doc.body.children].find(
      (el) => el.tagName === 'UL' && el.previousElementSibling?.textContent.trim() === heading,
    );
    if (!list) {
      const title = element('p');
      title.append(element('b', heading));
      list = element('ul');
      doc.body.append(title, list);
    }
    const link = element('a', text);
    link.setAttribute('href', url);
    const item = element('li');
    item.append(link);
    list.append(item);
  });
  return fresh.length ? doc.body.innerHTML : html;
}

export function source({ name, description, fetch, linkText }) {
  const self = { name, description };
  self.items = ko.observableArray([]);
  self.loading = ko.observable(false);
  self.error = ko.observable('');
  self.fetched = ko.observable(false);
  self.none = ko.pureComputed(() => self.fetched() && !self.items().length);
  const run = async () => {
    self.loading(true);
    self.error('');
    try {
      const chosen = new Set(self.items().filter((w) => w.selected()).map((w) => w.url + w.title));
      const warnings = await fetch();
      self.items(
        warnings.map((w) => ({ ...w, text: linkText(w), selected: ko.observable(chosen.has(w.url + w.title)) })),
      );
      self.fetched(true);
    } catch (error) {
      console.error(error);
      self.items([]);
      self.fetched(false);
      self.error(`Couldn’t get the warnings. ${error.message}`);
    }
    self.loading(false);
  };
  let running = null;
  // Asking again while one is on its way waits for that one.
  self.fetch = () => {
    running = running || run().finally(() => (running = null));
    return running;
  };
  return self;
}

/**
 * @param {object} deps
 * @param {{host: string}} [deps.params]
 * @param {(message: object) => Promise<object>} deps.sendMessage  to the background script
 * @param {(url: string) => Promise<boolean>} deps.requestPermission  must be called from the click
 * @param {typeof fetch} [deps.fetchImpl]
 * @param {(links: {heading: string, url: string, text: string}[]) => void} deps.insert
 * @param {() => void} deps.close
 */
export function WarningsGeneratorVM(deps) {
  const self = this;

  self.sources = [
    source({
      name: 'HazardsNearMe',
      description: 'Active NSW SES warnings.',
      fetch: () => fetchHazardWatchWarnings({ apiHost: deps.params?.host, sendMessage: deps.sendMessage }),
      linkText: (w) => (w.level ? `${w.level}: ${w.title}` : w.title),
    }),
    source({
      name: 'Bureau of Meteorology',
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
    }),
  ];

  const chosen = () =>
    self.sources.flatMap((s) =>
      s
        .items()
        .filter((w) => w.selected())
        .map(({ url, text }) => ({ heading: s.name, url, text })),
    );
  self.count = ko.pureComputed(() => chosen().length);
  self.insertText = ko.pureComputed(() => (self.count() ? `Insert ${self.count()}` : 'Insert'));
  self.nothing = ko.pureComputed(() => !self.count());
  // As the window opens, which is still the click Chrome needs to ask about bom.gov.au.
  self.sources.forEach((s) => s.fetch());
  self.close = () => deps.close();
  self.insert = () => {
    deps.insert(chosen());
    deps.close();
  };
}
