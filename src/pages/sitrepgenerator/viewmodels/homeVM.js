/*
  The first screen: the selected headquarters' events, and the list of one
  event's SITREPs ("View SITREPs").
*/

import ko from 'knockout';
import moment from 'moment';
import { formatDate, whenText } from '../lib/document.js';
import { readRecord } from '../lib/sitrepRecord.js';
import { shownEventNumber } from '../lib/eventNumber.js';

const FILTERS = [
  ['all', 'All'],
  ['draft', 'Draft'],
  ['published', 'Published'],
];

/**
 * @param {object} deps
 * @param {object} deps.store  see lib/sitrepStore.js
 * @param {object} deps.hq  an hqSelect holding the headquarters shown
 * @param {{newEvent: () => void, edit: (event: object, number: string) => void,
 *          next: (event: object) => void, view: (event: object, number: string) => void}} deps.open
 * @param {(screen: 'home'|'issues') => void} deps.show
 * @param {() => string} deps.memberId  the signed in user's
 * @param {(id: string) => string} deps.who  a member's name and ID
 */
export function homeVM({ store, hq, open, show, memberId, who }) {
  const checkedOutBy = (id) =>
    ko.pureComputed(() => (id ? `Checked out by ${id === memberId() ? 'you, ' : ''}${who(id)}` : ''));
  const others = (ids) => ids.filter((id) => id && id !== memberId());
  const warning = (ids) =>
    others(ids).length ? ` It is checked out by ${who(others(ids)[0])}, who may lose unsaved changes.` : '';
  const events = ko.observableArray([]);
  const error = ko.observable('');
  let latest = 0;
  // Counts moves between screens, so that a late answer can't move the page.
  let viewing = 0;

  /* An event with no number is told apart by its name, which only the report in
     the Ops Log has. It can't change, so each is read once. */
  const names = new Map(); // event id -> observable name
  function nameOf(event) {
    let name = names.get(event.id);
    if (name) return name;
    name = ko.observable('');
    names.set(event.id, name);
    store
      .read(event.latest.opsLogIds)
      .then((text) => name(readRecord(text)?.details.eventName || ''))
      .catch((err) => {
        console.warn('Couldn’t read the event’s name', err);
        names.delete(event.id); // try again next time it is listed
      });
    return name;
  }

  async function guard(action) {
    error('');
    try {
      await action();
    } catch (err) {
      console.error(err);
      error(err.message || String(err));
    }
  }

  /* Delete, then list what is there now, keeping why it failed if it did:
     listing clears the message. */
  async function removing(remove, list) {
    let failed = null;
    try {
      await remove();
    } catch (err) {
      console.error(err);
      failed = err;
    }
    await list(failed);
    if (failed) error(failed.message || String(failed));
  }

  async function refresh() {
    const selected = hq.value();
    const mine = ++latest;
    if (!selected) {
      events([]);
      return;
    }
    await guard(async () => {
      try {
        const found = await store.list(selected);
        if (mine === latest) events(found.map(card));
      } catch (err) {
        if (mine === latest) throw err; // else it is another HQ's trouble
      }
    });
  }

  /* ---- a question before deleting, or taking a SITREP over ---- */
  const asking = ko.observable(null);
  const ask = ({ action, button = 'Delete', ...text }) =>
    asking({
      ...text,
      button,
      confirm: () => {
        asking(null);
        return action();
      },
      cancel: () => asking(null),
    });

  /* ---- View SITREPs ---- */
  const current = ko.observable(null); // the event whose SITREPs are listed
  const issues = ko.observableArray([]);
  const filter = ko.observable('all');
  // Read from the report in the Ops Log: the index doesn't keep it.
  const eventName = ko.observable('');

  const heading = ko.pureComputed(() => [current()?.title, eventName()].filter(Boolean).join(' - '));

  function issueCard(event, issue) {
    const draft = issue.status === 'draft';
    const title = `SITREP ${issue.sitrepNumber}`;
    return {
      status: issue.status,
      title,
      when: whenText(issue),
      period: issue.statsFrom && issue.statsTo
        ? `Period ${formatDate(issue.statsFrom.slice(0, 10))} to ${formatDate(issue.statsTo.slice(0, 10))}`
        : '',
      badge: draft ? 'Draft' : 'Published',
      isDraft: draft,
      saved: `Last Edited ${moment(issue.savedAt).format('DD/MM/YYYY HH:mm')}`,
      checkedOut: checkedOutBy(issue.checkedOutBy),
      view: () => open.view(event, issue.sitrepNumber),
      edit: () => open.edit(event, issue.sitrepNumber),
      remove: () => {
        const last = issues().length === 1;
        ask({
          heading: 'Delete this SITREP?',
          subject: `${event.numberless ? heading() : event.title} ${title}`,
          effect: (last
            ? 'is the event’s only SITREP, so the event will be removed too.'
            : 'will be removed from this list.') + warning([issue.checkedOutBy]),
          action: () =>
            removing(
              () => store.removeIssue(event.id, issue.sitrepNumber),
              (failed) => (last && !failed ? back() : viewIssues(event)),
            ),
        });
      },
    };
  }

  async function viewIssues(event) {
    const mine = ++viewing;
    error('');
    try {
      const found = await store.issues(event.id);
      if (mine !== viewing) return;
      if (current()?.id !== event.id) filter('all');
      // The list is still wanted if the report can't be read from Beacon.
      let latest = null;
      try {
        latest = found.length ? readRecord((await store.latest(event.id)).text) : null;
      } catch (error) {
        console.error(error);
      }
      if (mine !== viewing) return;
      eventName(latest?.details.eventName || '');
      issues(found.map((issue) => issueCard(event, issue)));
      current(event);
      show('issues');
    } catch (err) {
      if (mine !== viewing) return;
      console.error(err);
      // Whatever was on screen has been checked in: go to All Events and say why.
      await back();
      error(err.message || String(err));
    }
  }

  function back() {
    viewing++;
    current(null);
    show('home');
    return refresh();
  }

  function card(event) {
    const published = event.latest?.status === 'published';
    const number = shownEventNumber(event.eventNumber);
    // The list and editor add the event's name to this themselves.
    const listed = { ...event, title: [event.hq.name, number].filter(Boolean).join(' - '), numberless: !number };
    const name = number || !event.latest ? null : nameOf(event);
    const title = ko.pureComputed(() => [listed.title, name?.()].filter(Boolean).join(' - '));
    const hint = published ? '' : `SITREP ${event.latest?.sitrepNumber} is still a draft. Publish it first.`;
    return {
      ...event,
      title,
      issuedText: `SITREPs Issued: ${event.issued}`,
      hasDraft: event.drafts > 0,
      canNext: published,
      nextHint: hint,
      next: () => {
        if (!published) return undefined;
        viewing++;
        return open.next(listed);
      },
      view: () => viewIssues(listed),
      remove: () =>
        ask({
          heading: 'Delete this event?',
          subject: title(),
          effect: `and its ${event.issued + event.drafts} SITREP(s) will be removed from this list.${warning(event.checkedOut)}`,
          action: () => removing(() => store.remove(event.id), refresh),
        }),
    };
  }

  hq.value.subscribe(() => {
    viewing++;
    events([]); // another headquarters' events must not stay under this name
    refresh();
  });

  return {
    hq,
    events,
    error,
    refresh,
    newEvent: () => {
      viewing++;
      return open.newEvent();
    },
    asking,
    ask,
    current,
    heading,
    filter,
    filters: FILTERS.map(([key, label]) => ({
      text: ko.pureComputed(
        () => `${label} (${key === 'all' ? issues().length : issues().filter((i) => i.status === key).length})`,
      ),
      active: ko.pureComputed(() => filter() === key),
      select: () => filter(key),
    })),
    cards: ko.pureComputed(() => issues().filter((i) => filter() === 'all' || i.status === filter())),
    back,
    /** Another screen is opening: a list still on its way mustn't replace it. */
    leave: () => {
      viewing++;
    },
    reload: () => current() && viewIssues(current()),
    /** An event's list: {id, title, numberless}. */
    showEvent: (event) => viewIssues(event),
  };
}
