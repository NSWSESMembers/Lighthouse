/*
  A text box that searches Beacon's events (by number or name) as it is typed
  into. What's typed is the value; choosing a suggestion replaces it.
*/

import ko from 'knockout';

const DELAY = 250;

/**
 * @param {object} deps
 * @param {(query: string) => Promise<object[]>} deps.search  Beacon events
 * @param {ko.Observable<string>} deps.value  what the box holds
 * @param {(event: {number: string, name: string}) => void} deps.choose
 */
export function eventPicker({ search, value, choose }) {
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

  async function run(text) {
    const mine = ++latest;
    try {
      const found = await search(text);
      if (mine !== latest) return;
      const events = found.filter((e) => e.Identifier || e.Name);
      active(-1);
      results(
        events.map((event, i) => {
          const number = event.Identifier || '';
          const name = event.Name || '';
          return {
            label: [number, name].filter(Boolean).join(' — '),
            isActive: ko.pureComputed(() => active() === i),
            choose: () => {
              close();
              choose({ number, name });
            },
          };
        }),
      );
      message(events.length ? '' : 'No event found. What you typed is kept.');
    } catch (err) {
      if (mine !== latest) return;
      console.error('Event search failed', err);
      results([]);
      message('Couldn’t search Beacon. What you typed is kept.');
    }
  }

  return {
    results,
    message,
    query: ko.pureComputed({
      read: () => value(),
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
      // Enter takes only a suggestion arrowed to: otherwise what's typed stays.
      else if (event.key === 'Enter') (active() < 0 ? close : list[active()].choose)();
      else return true;
      return false;
    },
    // Keeps the box focused while a suggestion is being clicked.
    hold: () => false,
    onBlur: close,
  };
}
