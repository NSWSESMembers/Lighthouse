/*
  A box that holds one headquarters (a unit, zone or cluster) and searches for
  another when typed into.
*/

import ko from 'knockout';
import { hqPicker } from '../../shared/hqPicker.js';
import { searchClusters } from './clusters.js';

const ZONE = 2;

/**
 * @param {object} deps
 * @param {(query: string) => Promise<object[]>} deps.search  Beacon entities
 * @param {() => object[]} deps.clusters  as groupClusters gives them
 * @param {(hq: {type: 'unit'|'zone'|'cluster', id: string, name: string}) => void} [deps.choose]
 */
export function hqSelect({ search, clusters, choose }) {
  const value = ko.observable(null);
  const typing = ko.observable(null); // what's in the box while searching
  const set = (hq) => {
    typing(null);
    picker.query('');
    value(hq);
    choose?.(hq);
  };
  const picker = hqPicker({
    search,
    children: async () => [],
    choose: (entity) =>
      set({ type: entity.EntityTypeId === ZONE ? 'zone' : 'unit', id: String(entity.Id), name: entity.Name }),
    extra: (query) =>
      searchClusters(clusters(), query).map((c) => ({
        name: `${c.name} (cluster)`,
        choose: () => set({ type: 'cluster', id: c.id, name: c.name }),
      })),
  });
  return {
    value,
    results: picker.results,
    message: picker.message,
    text: ko.pureComputed({
      read: () => typing() ?? value()?.name ?? '',
      write: (text) => {
        typing(text);
        picker.query(text);
      },
    }),
    onFocus: (_data, event) => {
      event?.target?.select?.();
      return true;
    },
    onKeydown: picker.onKeydown,
    hold: picker.hold,
    onBlur: () => {
      typing(null);
      picker.query('');
      picker.onBlur();
    },
  };
}
