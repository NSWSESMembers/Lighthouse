/*
  Search Beacon for headquarters and build up a list of them, as LAD's
  "Filter by Headquarters" does: the suggestions stay open while several are
  added, and a zone in the list has a button that adds the HQs under it.
*/

import ko from 'knockout';

const DELAY = 250;
// As LAD's filter tells a zone from a unit.
const ZONE = 2;

/**
 * @param {object} deps
 * @param {(query: string) => Promise<object[]>} deps.search  Beacon entities
 * @param {(id: string|number) => Promise<object[]>} deps.children  an entity's direct children
 * @param {(entity: object) => void} [deps.choose]  take a suggestion instead of adding it to the list
 * @param {(query: string) => {name: string, added?: () => boolean, choose: () => void}[]} [deps.extra]
 *        suggestions of the page's own, listed before Beacon's
 */
export function hqPicker({ search, children, choose, extra }) {
  const selected = ko.observableArray([]);
  const query = ko.observable('');
  const results = ko.observableArray([]);
  const message = ko.observable('');
  const error = ko.observable('');
  const active = ko.observable(-1);
  let timer = null;
  let latest = 0;

  const has = (id) => selected().some((hq) => hq.id === String(id));

  function add(entity) {
    if (has(entity.Id)) return;
    const hq = {
      id: String(entity.Id),
      name: entity.Name || String(entity.Id),
      // An observable: it may only be learnt after the HQ is listed.
      isZone: ko.observable(entity.EntityTypeId === ZONE),
      expanding: ko.observable(false),
      remove: () => selected.remove(hq),
      expand: async () => {
        if (hq.expanding()) return;
        hq.expanding(true);
        error('');
        try {
          (await children(hq.id)).forEach(add);
        } catch (err) {
          console.error('Loading child HQs failed', err);
          error(`Couldn’t add the HQs under ${hq.name}.`);
        }
        hq.expanding(false);
      },
    };
    selected.push(hq);
  }

  /** Fills in what a listed HQ was added without. */
  function learn(entity) {
    const hq = selected().find((h) => h.id === String(entity.Id));
    hq?.isZone(entity.EntityTypeId === ZONE);
  }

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
      // Only headquarters carry a status; the rest are other Beacon entities.
      const hqs = found.filter((e) => e.HeadquartersStatusTypeId != null && e.Name);
      active(-1);
      const own = (extra?.(text) || []).map((item) => ({
        name: item.name,
        added: () => !!item.added?.(),
        choose: item.choose,
      }));
      const beacon = hqs.map((entity) => ({
        name: entity.Name,
        added: () => has(entity.Id),
        choose: () => (choose || add)(entity),
      }));
      results(
        [...own, ...beacon].map((item, i) => ({
          name: item.name,
          isActive: ko.pureComputed(() => active() === i),
          added: ko.pureComputed(item.added),
          choose: item.choose,
        })),
      );
      message(hqs.length || own.length ? '' : 'No HQ found by that name.');
    } catch (err) {
      if (mine !== latest) return;
      console.error('HQ search failed', err);
      results([]);
      message('Couldn’t search Beacon.');
    }
  }

  return {
    selected,
    add,
    learn,
    count: ko.pureComputed(() => selected().length),
    clear: () => selected([]),
    results,
    message,
    error,
    query: ko.pureComputed({
      read: query,
      write: (text) => {
        if (text === query()) return;
        query(text);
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
    // Keeps the box focused, so choosing a suggestion doesn't close the list.
    hold: () => false,
    onBlur: close,
  };
}
