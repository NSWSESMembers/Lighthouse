/* eslint-disable @typescript-eslint/no-this-alias */
/*
  The "Generate" window on Current Warnings: it fetches the HazardWatch and
  Bureau warnings as it opens; tick the ones that apply, and Insert adds a link
  for each to the field. Nothing starts ticked.
*/

import ko from 'knockout';
import { bomSource, hazardSource } from '../../../shared/warnings/sources.js';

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

  self.sources = [hazardSource('HazardsNearMe', deps), bomSource('Bureau of Meteorology', deps)];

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
