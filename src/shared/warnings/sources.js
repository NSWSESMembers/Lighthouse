/*
  The warning feeds as lists to tick from, for the IAP and SITREP Generators'
  windows.
*/

import ko from 'knockout';
import { fetchHazardWatchWarnings } from './hazardWatch.js';
import { BOM_WARNINGS_URL, fetchBomWarnings } from './bom.js';

/**
 * One feed and what has been fetched from it.
 *
 * @param {object} opts
 * @param {string} opts.name
 * @param {string} opts.description
 * @param {() => Promise<object[]>} opts.fetch  the warnings, each with a title and url
 * @param {(warning: object) => string} opts.linkText
 */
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
 * @param {string} name  the page's heading for the feed
 * @param {{params?: {host: string}, sendMessage: (message: object) => Promise<object>}} deps
 */
export const hazardSource = (name, deps) =>
  source({
    name,
    description: 'Active NSW SES warnings.',
    fetch: () => fetchHazardWatchWarnings({ apiHost: deps.params?.host, sendMessage: deps.sendMessage }),
    linkText: (w) => (w.level ? `${w.level}: ${w.title}` : w.title),
  });

/**
 * @param {string} name  the page's heading for the feed
 * @param {{requestPermission: (url: string) => Promise<boolean>, fetchImpl?: typeof fetch}} deps
 *   requestPermission must be called from the click that asked for the warnings
 */
export const bomSource = (name, deps) =>
  source({
    name,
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
