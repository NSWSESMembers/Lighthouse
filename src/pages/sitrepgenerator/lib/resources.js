/*
  SES Resources' "Fetch": the teams activated right now at the included
  headquarters (Beacon's teams, as Team Summary shows them), as bulleted
  totals, with the reporting period's unique members (memberActivity.js).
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
 * @param {object[]} teams  the activated teams
 * @param {number|null} [inPeriod]  unique members in the field over the
 *   reporting period, null when unknown
 * @returns {string[]}  "3 active SES Field Teams with 12 members (total of 20 SES members
 *   were active in the field during the reporting period)." for the Field teams; no line when
 *   they have no members and nobody was in the field over the period.
 */
export function resourceLines(teams, inPeriod = null) {
  const field = teams.filter((t) => t.TeamType?.Name === 'Field');
  const crew = members(field);
  return [
    ...(crew || inPeriod
      ? [
        `${counted(field.length, 'active SES Field Team')} with ${counted(crew, 'member')}` +
          (inPeriod === null
            ? '.'
            : ` (total of ${counted(inPeriod, 'SES member')} ${inPeriod === 1 ? 'was' : 'were'} active in the field during the reporting period).`),
      ]
      : []),
  ];
}

// Also earlier wordings, and the IMT Personnel line once fetched.
const FETCHED = /^\d+ active SES (Field Teams? (\(\d+ members?\)|with \d+ members?( \(total of \d+ (unique )?SES members? (was|were) active in the field during the (operational|reporting) period\))?)\.|IMT Personnel\.?)$/;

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
