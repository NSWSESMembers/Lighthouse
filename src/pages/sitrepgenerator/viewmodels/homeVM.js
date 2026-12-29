/*
  The first screen: the selected headquarters' events, and the list of one
  event's SITREPs ("View SITREPs").
*/

import ko from 'knockout';
import moment from 'moment';
import { formatDate, whenText } from '../lib/document.js';
import { readRecord } from '../lib/sitrepRecord.js';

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

  async function guard(action) {
    error('');
    try {
      await action();
    } catch (err) {
      console.error(err);
      error(err.message || String(err));
    }
  }

  async function refresh() {
    const selected = hq.value();
    const mine = ++latest;
    if (!selected) {
      events([]);
      return;
    }
    await guard(async () => {
      const found = await store.list(selected);
      if (mine === latest) events(found.map(card));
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
          subject: `${event.title} ${title}`,
          effect: (last
            ? 'is the event’s only SITREP, so the event will be removed too.'
            : 'will be removed from this list.') + warning([issue.checkedOutBy]),
          action: async () => {
            await guard(() => store.removeIssue(event.id, issue.sitrepNumber));
            if (last) await back();
            else await viewIssues(event);
          },
        });
      },
    };
  }

  async function viewIssues(event) {
    await guard(async () => {
      const found = await store.issues(event.id);
      if (current()?.id !== event.id) filter('all');
      // The list is still wanted if the report can't be read from Beacon.
      let latest = null;
      try {
        latest = found.length ? readRecord((await store.latest(event.id)).text) : null;
      } catch (error) {
        console.error(error);
      }
      eventName(latest?.details.eventName || '');
      issues(found.map((issue) => issueCard(event, issue)));
      current(event);
      show('issues');
    });
  }

  function back() {
    current(null);
    show('home');
    return refresh();
  }

  function card(event) {
    const published = event.latest?.status === 'published';
    const title = `${event.hq.name} - ${event.eventNumber}`;
    const hint = published ? '' : `SITREP ${event.latest?.sitrepNumber} is still a draft. Publish it first.`;
    return {
      ...event,
      title,
      issuedText: `SITREPs Issued: ${event.issued}`,
      hasDraft: event.drafts > 0,
      canNext: published,
      nextHint: hint,
      next: () => published && open.next({ ...event, title }),
      view: () => viewIssues({ ...event, title }),
      remove: () =>
        ask({
          heading: 'Delete this event?',
          subject: title,
          effect: `and its ${event.issued + event.drafts} SITREP(s) will be removed from this list.${warning(event.checkedOut)}`,
          action: async () => {
            await guard(() => store.remove(event.id));
            await refresh();
          },
        }),
    };
  }

  hq.value.subscribe(() => refresh());

  return {
    hq,
    events,
    error,
    refresh,
    newEvent: () => open.newEvent(),
    asking,
    ask,
    current,
    heading: ko.pureComputed(() => [current()?.title, eventName()].filter(Boolean).join(' - ')),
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
    reload: () => current() && viewIssues(current()),
    /** An event's list: {id, title}. */
    showEvent: (event) => viewIssues(event),
  };
}
