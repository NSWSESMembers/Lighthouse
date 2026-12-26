/*
  SES Resources' "Fetch": the teams activated right now at the included
  headquarters (Beacon's teams, as Team Summary shows them), as bulleted
  totals.
*/

// Beacon's team status "Activated".
const ACTIVATED = 3;

/**
 * @param {object} client  BeaconClient
 * @param {{hqIds: string[], now: Date}} query  at least one HQ
 * @param {{host: string, userId: string, token: string}} ctx
 * @returns {Promise<object[]>}  Teams/Search results
 */
export async function fetchActiveTeams(client, { hqIds, now }, ctx) {
  // Teams/Search wants the window the team's status began in: a year back, as LAD's team map does.
  const from = new Date(now);
  from.setFullYear(from.getFullYear() - 1);
  const { results } = await client.team.search(
    hqIds.map((Id) => ({ Id })),
    from,
    now,
    { ...ctx, statusTypes: [ACTIVATED] },
  );
  return results;
}

/** People on these teams, each counted once. */
const members = (teams) => new Set(teams.flatMap((t) => (t.Members || []).map((m) => m.Person?.Id).filter(Boolean))).size;
const counted = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

/**
 * @returns {string[]}  "3 active SES Field Teams (12 members)." and "4 active SES IMT Personnel."
 *   (Operations teams). A kind with no active members gets no line.
 */
export function resourceLines(teams) {
  const ofType = (name) => teams.filter((t) => t.TeamType?.Name === name);
  const field = ofType('Field');
  const crew = members(field);
  const imt = members(ofType('Operations'));
  return [
    ...(crew ? [`${field.length} active SES Field Team${field.length === 1 ? '' : 's'} (${counted(crew, 'member')}).`] : []),
    ...(imt ? [`${imt} active SES IMT Personnel.`] : []),
  ];
}

const FETCHED = /^\d+ active SES (Field Teams? \(\d+ members?\)\.|IMT Personnel\.?)$/;

/** Bullets the lines at the top of the field, in place of any fetched before. */
export function withResourceLines(html, lines) {
  const doc = new DOMParser().parseFromString(html || '', 'text/html');
  doc.body.querySelectorAll('li').forEach((li) => FETCHED.test(li.textContent.trim()) && li.remove());
  doc.body.querySelectorAll('ul').forEach((ul) => !ul.children.length && ul.remove());
  if (lines.length) {
    let list = doc.body.firstElementChild?.tagName === 'UL' ? doc.body.firstElementChild : null;
    if (!list) doc.body.prepend((list = doc.createElement('ul')));
    list.prepend(...lines.map((line) => Object.assign(doc.createElement('li'), { textContent: line })));
  }
  return doc.body.innerHTML;
}
