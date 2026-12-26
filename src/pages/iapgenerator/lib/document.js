/*
  Builds the finished IAP as HTML for the on-screen preview and printing (the
  Word download is built from the template itself, see docx.js). Plain strings
  are escaped here; rich text was sanitised on the way in.
*/

import { EXECUTION_INDEX, PRIORITIES, SECTIONS } from './templates.js';
import { contactNeedsDetail } from './plan.js';
import { escapeHtml as esc, fillLocation } from './richText.js';
import { GENERIC_LINKS } from './genericLinks.js';

export const LOCATIONS_HEADING = 'Welfare Locations (on SES Account):';
export const PERSONNEL_HEADING = 'Key IMT Personnel:';
const dashed = (values) =>
  values
    .map((v) => v.trim())
    .filter(Boolean)
    .join(' - ');
const filled = (row) => Object.values(row).some((v) => v.trim());

export function formatDate(iso) {
  const [y, m, d] = String(iso || '').split('-');
  return d ? `${Number(d)}/${Number(m)}/${y}` : '';
}

/** The template writes the mission straight under its section bar. */
export const hidesTitle = (block) => block.locked && block.title === 'Mission statement';

/** Puts the Incident Controller's name where the template wording says "IC Name". */
export const fillNames = (html, details) =>
  details.icName ? html.replace(/\bIC Name\b/g, () => esc(details.icName)) : html;

const linksHtml = () =>
  '<table class="iap-links"><tr>' +
  GENERIC_LINKS.map(
    ({ heading, links }) =>
      `<td><b>${heading}</b>` +
      links.map(({ name, url }) => `<br><a href="${url}" target="_blank" rel="noopener noreferrer">${name}</a>`).join('') +
      '</td>',
  ).join('') +
  '</tr></table>';

/** The rows of a welfare or communications block that are worth printing. */
export function blockRows(block) {
  return {
    locations: (block.locations || []).filter(filled).map((l) => dashed([l.name, l.address, l.hours, l.info])),
    personnel: (block.personnel || [])
      .filter((p) => p.role.trim() && p.name.trim())
      .map((p) => dashed([p.role, p.name, p.phone])),
    radio: (block.radio || []).filter(filled),
    contacts: (block.contacts || [])
      .filter((c) => c.name.trim() || !contactNeedsDetail(c))
      .map((c) => ({ name: c.name, details: [c.phone, c.email].filter((v) => v.trim()).join(' · ') })),
  };
}

function blockHtml(block, details, gap) {
  const rows = blockRows(block);
  let body;
  if (block.kind === 'priorities') {
    body = `<ol>${PRIORITIES.map((p) => `<li>${p}</li>`).join('')}</ol>`;
  } else if (block.kind === 'comms') {
    body =
      (rows.radio.length
        ? rows.radio.map((r) => `<p>${esc(r.area) || gap('Area')} - ${esc(r.channel) || gap('Channel')}</p>`).join('')
        : gap('No radio channels yet')) +
      rows.contacts
        .map((c) => `<p>${esc(c.name)} ${esc(c.details) || gap('phone or email needed')}</p>`)
        .join('');
  } else {
    body = block.html
      ? `<div>${fillNames(fillLocation(block.html, details.location), details)}</div>`
      : rows.locations.length || rows.personnel.length || block.genericLinks
        ? ''
        : gap('Not written yet');
    const listed = (heading, lines, bold) =>
      lines.length ? `<p>${bold ? `<b>${heading}</b>` : heading}</p><ul>${lines.map((line) => `<li>${esc(line)}</li>`).join('')}</ul>` : '';
    body += listed(PERSONNEL_HEADING, rows.personnel, true) + listed(LOCATIONS_HEADING, rows.locations);
    if (block.genericLinks) body += linksHtml();
  }
  const title = hidesTitle(block) ? '' : `<h3>${esc(block.title) || gap('Untitled block')}</h3>`;
  return title + body;
}

function objectivesHtml(objectives, location, gap) {
  return objectives
    .map(
      (o, i) =>
        `<h3>Objective ${i + 1}: ${o.name ? fillLocation(o.name, location) : gap('Name this objective')}</h3><ol class="iap-strategies">` +
        o.strategies
          .filter(Boolean)
          .map((s) => `<li><b>Strategy –</b> ${fillLocation(s, location)}</li>`)
          .join('') +
        '</ol>',
    )
    .join('');
}

/**
 * The preview and the printed page, laid out like the Word template.
 *
 * @param {object} plan  {details, sections, objectives}; sections null before a template is chosen
 * @param {object} [opts]
 * @param {number} [opts.current]  section index to highlight (preview only)
 * @param {boolean} [opts.draft=true]  mark what's still missing
 */
export function documentHtml(plan, { current = -1, draft = true } = {}) {
  const gap = (text) => (draft ? `<span class="iap-gap">${text}</span>` : '');
  const d = plan.details;
  const cell = (label, value) => `<td><b>${label}:</b> ${esc(value) || gap('—')}</td>`;
  let html =
    '<div class="iap-fouo">FOR OFFICIAL USE ONLY</div>' +
    '<div class="iap-masthead"><img src="../templates/iap/ses-logo.jpeg" alt="NSW State Emergency Service">' +
    `<h1>INCIDENT ACTION PLAN<br>${esc(d.type) || gap('Event type')} Event</h1>` +
    `<div class="iap-when">${esc(d.time)}, ${formatDate(d.date)}</div></div>` +
    '<table class="iap-meta">' +
    `<tr>${cell('ISSUE #', d.issue)}${cell('NSW SES Event Number', d.number)}</tr>` +
    `<tr>${cell('Event type', d.type)}${cell('Event Location', d.location)}</tr></table>`;
  if (!plan.sections) return draft ? `${html}<p>Choose a template to see the plan take shape.</p>` : html;

  html += plan.sections
    .map((blocks, i) => {
      const on = blocks.filter((b) => b.include);
      const render = (list) => list.map((b) => blockHtml(b, d, gap)).join('');
      const body =
        i === EXECUTION_INDEX
          ? render(on.filter((b) => b.kind === 'priorities')) +
            objectivesHtml(plan.objectives, d.location, gap) +
            render(on.filter((b) => b.kind !== 'priorities'))
          : render(on);
      const cls = i === current ? ' class="iap-current"' : '';
      return `<section${cls}><h2>${esc(SECTIONS[i].heading)}</h2>${body}</section>`;
    })
    .join('');

  const person = (label, role, name) =>
    `<tr><td>${label}: ${esc(role) || gap('Role')}</td><td>Name:</td><td>${esc(name) || gap('Name')}</td></tr>`;
  return (
    html +
    '<table class="iap-auth"><tr><th colspan="3">AUTHORISATION</th></tr>' +
    person('Prepared By', d.preparedRole, d.preparedName) +
    person('Approved By', 'Incident Controller', d.icName) +
    '</table>'
  );
}

export function fileName(details, extension = 'docx') {
  const parts = ['IAP', details.number, details.issue && `Issue ${details.issue}`, details.date].filter(Boolean);
  return `${parts.join(' ').replace(/[\\/:*?"<>|]+/g, '-')}.${extension}`;
}
