/*
  Type-ahead for an HQ setting. The setting's value is whatever is in the box,
  so a plan can still name an HQ that the search can't find (or be written
  before Beacon has answered).
*/

import ko from 'knockout';

const DELAY = 250;

/**
 * @param {ko.Observable<string>} value  the setting's value: the HQ's name
 * @param {(query: string) => Promise<object[]>} search  Beacon entities
 */
export function hqSearch(value, search) {
  const results = ko.observableArray([]);
  const message = ko.observable('');
  const active = ko.observable(-1);
  let timer = null;
  let latest = 0;

  const close = () => {
    clearTimeout(timer);
    latest += 1; // whatever is still on its way is no longer wanted
    results([]);
    message('');
    active(-1);
  };

  const choose = (name) => {
    value(name);
    close();
  };

  async function run(text) {
    const mine = ++latest;
    try {
      const found = await search(text);
      if (mine !== latest) return;
      // Only headquarters carry a status; the rest are other Beacon entities.
      const names = found.filter((e) => e.HeadquartersStatusTypeId != null && e.Name).map((e) => e.Name);
      active(-1);
      results(
        names.map((name, i) => ({
          name,
          isActive: ko.pureComputed(() => active() === i),
          choose: () => choose(name),
        })),
      );
      message(names.length ? '' : 'No HQ found by that name.');
    } catch (err) {
      if (mine !== latest) return;
      console.error('IAP Generator: HQ search failed', err);
      results([]);
      message('Couldn’t search Beacon. You can still type the name.');
    }
  }

  return {
    results,
    message,
    // Only typing searches: loading a saved plan just fills the box.
    query: ko.pureComputed({
      read: value,
      write: (text) => {
        if (text === value()) return;
        value(text);
        close();
        if (text.trim().length >= 2) timer = setTimeout(() => run(text.trim()), DELAY);
      },
    }),
    onKeydown(_data, event) {
      const list = results();
      if (event.key === 'Escape') close();
      else if (!list.length) return true;
      else if (event.key === 'ArrowDown') active(Math.min(active() + 1, list.length - 1));
      else if (event.key === 'ArrowUp') active(Math.max(active() - 1, 0));
      else if (event.key === 'Enter') list[Math.max(active(), 0)].choose();
      else return true;
      return false;
    },
    // Late enough for a click on a suggestion to land first.
    onBlur: () => setTimeout(close, 200),
  };
}
