/*
  Names to show beside Member IDs. They are looked up in Beacon when shown and
  held only on this page: the index keeps the Member ID and nothing else.
*/

import ko from 'knockout';

/** @param {(memberId: string) => Promise<object[]>} search  Beacon Users/Search */
export function memberNames(search) {
  const names = new Map(); // id -> observable name, '' until known
  const lookups = new Map();

  const nameOf = (id) => {
    if (!names.has(id)) names.set(id, ko.observable(''));
    return names.get(id);
  };

  function ready(id) {
    if (!lookups.has(id)) {
      lookups.set(
        id,
        (async () => {
          try {
            // The search matches parts of names and emails too: only take the ID's owner.
            const user = (await search(id)).find((r) => String(r.Username) === id);
            if (user) nameOf(id)([user.Firstname, user.Lastname].filter(Boolean).join(' '));
          } catch (error) {
            console.warn('SITREP Generator: couldn’t look up a member’s name', error);
            lookups.delete(id); // try again next time it is shown
          }
        })(),
      );
    }
    return lookups.get(id);
  }

  return {
    ready,
    /** "Name (ID)", or "member ID" while or where the name isn't known. */
    label(id) {
      ready(id);
      const name = nameOf(id)();
      return name ? `${name} (${id})` : `member ${id}`;
    },
  };
}
