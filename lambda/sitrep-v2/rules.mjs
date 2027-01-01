/*
  The rules of the SITREP index: which Ops Log entries make up each SITREP of
  each event at one headquarters, and who has one checked out.

  Pure functions over one headquarters' document, changing it in place. Nothing
  here knows about AWS. Each runs again from a fresh copy when a write loses a
  race, so the checks and the change always see the same data.

  Document: { version: 1, events: [{ id, eventNumber, hq, createdAt,
              pendingUntil, deletedAt, issues: [{ ...Issue, checkoutId, deletedAt }] }] }
*/

export const PENDING_MS = 15 * 60 * 1000;
export const KEEP_DELETED_MS = 90 * 24 * 60 * 60 * 1000;

/** A refusal the user is told about. */
export class RuleError extends Error {
  constructor(status, code, message, extra = {}) {
    super(message);
    Object.assign(this, { status, code, extra });
  }
}

export const emptyDocument = () => ({ version: 1, events: [] });

const noEvent = () => new RuleError(404, 'not_found', 'That event no longer exists.');
const noIssue = (n) => new RuleError(404, 'not_found', `There is no SITREP ${n} for this event.`);
const sameNumber = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();
const byNumber = (a, b) => Number(b.sitrepNumber) - Number(a.sitrepNumber);

/** A number reserved for an event whose first SITREP never arrived is given up. */
const lapsed = (event, now) => !!event.pendingUntil && Date.parse(event.pendingUntil) <= now.getTime();
const isLive = (event, now) => !event.deletedAt && !lapsed(event, now);
const liveIssues = (event) => event.issues.filter((i) => !i.deletedAt);
const issueOf = (event, n) => liveIssues(event).find((i) => i.sitrepNumber === n);

export function findEvent(doc, eventId, now) {
  const event = doc.events.find((e) => e.id === eventId && isLive(e, now));
  if (!event) throw noEvent();
  return event;
}

function findIssue(doc, eventId, n, now) {
  const issue = issueOf(findEvent(doc, eventId, now), n);
  if (!issue) throw noIssue(n);
  return issue;
}

/** What clients see: never the checkout id, which only its holder may know. */
const publicIssue = ({ checkoutId: _checkoutId, deletedAt: _deletedAt, ...issue }) => ({
  ...issue,
  opsLogIds: [...issue.opsLogIds],
});

function summary(event) {
  const issues = liveIssues(event).sort(byNumber);
  return {
    id: event.id,
    eventNumber: event.eventNumber,
    hq: { ...event.hq },
    createdAt: event.createdAt,
    issued: issues.filter((i) => i.status === 'published').length,
    drafts: issues.filter((i) => i.status === 'draft').length,
    checkedOut: issues.filter((i) => i.checkedOutBy).map((i) => i.checkedOutBy),
    latest: issues[0] ? publicIssue(issues[0]) : null,
  };
}

export function listEvents(doc, now) {
  return doc.events
    .filter((event) => isLive(event, now) && liveIssues(event).length)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map(summary);
}

export function listIssues(doc, eventId, now) {
  return liveIssues(findEvent(doc, eventId, now)).sort(byNumber).map(publicIssue);
}

/** Reserves the number at once, so two people can't create the same event. */
export function createEvent(doc, { id, hq, eventNumber }, now) {
  // This same write landing twice, as when S3's answer to the first was lost.
  const mine = doc.events.find((e) => e.id === id);
  if (mine) return summary(mine);
  const taken = doc.events.some((e) => isLive(e, now) && sameNumber(e.eventNumber, eventNumber));
  if (taken) throw new RuleError(409, 'duplicate_event', `${hq.name} already has an event numbered ${eventNumber}.`);
  const event = {
    id,
    eventNumber,
    hq: { ...hq },
    createdAt: now.toISOString(),
    pendingUntil: new Date(now.getTime() + PENDING_MS).toISOString(),
    deletedAt: '',
    issues: [],
  };
  doc.events.push(event);
  return summary(event);
}

/** Already gone is as good as deleted. @returns {boolean} whether it was there */
export function removeEvent(doc, eventId, now) {
  const event = doc.events.find((e) => e.id === eventId && isLive(e, now));
  if (event) event.deletedAt = now.toISOString();
  return !!event;
}

/**
 * The issue a save would replace (undefined for a new one), having checked that
 * the save is allowed.
 *
 * @param {object} event
 * @param {{was: string|null, sitrepNumber: string, publish: boolean, checkoutId: string}} save
 *        was: the number the issue had when opened; null for a new issue
 */
function replaced(event, { was, sitrepNumber, publish, checkoutId }) {
  const before = was === null ? undefined : issueOf(event, was);
  // Deleted since it was opened: saving must not bring it back.
  if (was !== null && !before) throw noIssue(was);
  // Holds after a release too, or an old tab could undo later work.
  if (before?.checkoutId && before.checkoutId !== checkoutId) {
    throw new RuleError(409, 'checkout_lost', 'Someone else has taken over this SITREP.', { by: before.checkedOutBy });
  }
  const clash = issueOf(event, sitrepNumber);
  if (clash && clash !== before) {
    throw new RuleError(409, 'number_exists', `SITREP ${sitrepNumber} already exists for this event.`);
  }
  const staysDraft = !publish && before?.status !== 'published';
  const draft = staysDraft && liveIssues(event).find((i) => i !== before && i.status === 'draft');
  if (draft) {
    throw new RuleError(409, 'draft_exists', `SITREP ${draft.sitrepNumber} is still a draft. An event can only have one.`);
  }
  return before;
}

/** Advice, before anything is written to Beacon. saveIssue checks it all again. */
export function checkSave(doc, eventId, save, now) {
  const before = replaced(findEvent(doc, eventId, now), save);
  return before ? publicIssue(before) : null;
}

const sameList = (a, b) => a.length === b.length && a.every((id, i) => id === b[i]);

/**
 * The issue, if this same save has already landed and only its answer was lost:
 * a new issue, or a renumber, whose number is now taken by itself.
 */
function alreadySaved(event, { was, sitrepNumber, checkoutId }, opsLogIds, memberId) {
  const issue = issueOf(event, sitrepNumber);
  if (!issue || issue.authorId !== memberId || !sameList(issue.opsLogIds, opsLogIds)) return null;
  if (was === null) return issue;
  return !issueOf(event, was) && issue.checkoutId === checkoutId ? issue : null;
}

export function saveIssue(doc, eventId, { was, publish, checkoutId, details, opsLogIds, memberId }, now) {
  const event = findEvent(doc, eventId, now);
  const save = { was, publish, checkoutId, sitrepNumber: details.sitrepNumber };
  const landed = alreadySaved(event, save, opsLogIds, memberId);
  if (landed) return publicIssue(landed);

  const before = replaced(event, save);
  const at = now.toISOString();
  const issue = {
    ...details,
    status: publish || before?.status === 'published' ? 'published' : 'draft',
    savedAt: at,
    publishedAt: publish ? at : before?.publishedAt || '',
    authorId: memberId,
    checkedOutBy: before?.checkedOutBy || '',
    checkoutId: before?.checkoutId || '',
    deletedAt: '',
    opsLogIds: [...opsLogIds],
  };
  if (before) event.issues.splice(event.issues.indexOf(before), 1, issue);
  else event.issues.push(issue);
  event.pendingUntil = '';
  return publicIssue(issue);
}

/** Takes the issue, from whoever has it. */
export function checkout(doc, eventId, n, { memberId, checkoutId }, now) {
  const issue = findIssue(doc, eventId, n, now);
  issue.checkedOutBy = memberId;
  issue.checkoutId = checkoutId;
}

/** Whether a checkout still stands, and if not who has the issue. */
export function holds(doc, eventId, n, checkoutId, now) {
  const issue = findIssue(doc, eventId, n, now);
  return { held: issue.checkoutId === checkoutId, by: issue.checkedOutBy };
}

/** Keeps the id, so that whoever held it before stays locked out. */
export function release(doc, eventId, n, checkoutId, now) {
  const event = doc.events.find((e) => e.id === eventId && isLive(e, now));
  const issue = event && issueOf(event, n);
  if (!issue?.checkedOutBy || issue.checkoutId !== checkoutId) return false;
  issue.checkedOutBy = '';
  return true;
}

/** The event goes with its last issue: it would have nothing left. */
export function removeIssue(doc, eventId, n, now) {
  const event = findEvent(doc, eventId, now);
  findIssue(doc, eventId, n, now).deletedAt = now.toISOString();
  if (!liveIssues(event).length) event.deletedAt = now.toISOString();
}

/** Drops, for good, what was deleted over 90 days ago and lapsed reservations. */
export function prune(doc, now) {
  const kept = ({ deletedAt }) => !deletedAt || now.getTime() - Date.parse(deletedAt) <= KEEP_DELETED_MS;
  doc.events = doc.events.filter((event) => kept(event) && !lapsed(event, now));
  doc.events.forEach((event) => {
    event.issues = event.issues.filter(kept);
  });
}
