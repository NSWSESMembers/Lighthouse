/*
  What a SITREP says, shared by the preview, the Word file and the PDF.
  Plain strings are escaped here; rich text was sanitised on the way in.
*/

import { escapeHtml as esc } from '../../iapgenerator/lib/richText.js';
import { BOM_HEADING, HAZARDS_HEADING, hazardHtml } from './warnings.js';
import { riverHtml } from './rivers.js';

export const TITLE = 'Situation Report';
export const FORM_NAME = 'Incident Management Form 4.02 Situation Report';
export const FORM_VERSION = 'Version 3.2 May 2020';

/** Is there anything to read in this rich text? */
export const written = (html) => !!String(html || '').replace(/<[^>]*>|&nbsp;/g, '').trim();

export function formatDate(iso) {
  const [y, m, d] = String(iso || '').split('-');
  return d ? `${d}/${m}/${y}` : '';
}

/** "0930hrs, 15/10/2026", as the template's title has it. */
export const whenText = ({ time, date }) =>
  [time && `${time.replace(':', '')}hrs`, formatDate(date)].filter(Boolean).join(', ');

/** "Reporting period: 0930hrs, 25/12/2026 to …", or '' until both ends are set. */
export function periodText({ statsFrom, statsTo }) {
  const [from, to] = [statsFrom, statsTo].map((value) => {
    const [date, time] = String(value || '').split('T');
    return time ? whenText({ date, time }) : '';
  });
  return from && to ? `Reporting period: ${from} to ${to}` : '';
}

/** The template's closing line, or '' when neither of its two applies yet. */
export function nextReportText({ noFurther, nextTime, nextDate }) {
  if (noFurther) return 'No further situation reports will be issued for this event';
  if (!nextTime || !nextDate) return '';
  return (
    'Unless there is a significant change, the next situation report will be issued at ' +
    `${nextTime.replace(':', '')}hrs on ${formatDate(nextDate)}`
  );
}

/**
 * The fields of a section worth printing: included ones with something in them.
 * A fixed field is named only where its section has others and shows names; a
 * block the user added always carries its heading.
 */
export function printedBlocks(section) {
  const named = !section.untitled && section.blocks.filter((b) => !b.custom).length > 1;
  return section.blocks
    .filter((b) => b.include !== false)
    .filter((b) => written(b.html) || written(b.bom) || b.images?.length || b.hazards?.length || b.rivers?.length)
    .map((block) => ({
      title: block.custom || named ? block.title : '',
      titleNew: !!block.titleNew,
      html: block.html,
      images: block.images || [],
      bom: written(block.bom) ? block.bom : '',
      hazards: block.hazards || [],
      previousHazards: block.previousHazards || null,
      rivers: block.rivers || [],
      previousRivers: block.previousRivers || null,
    }));
}

const imagesHtml = (images) =>
  images.length
    ? `<div class="sr-charts">${images.map((i) => `<img src="${esc(i.src)}" alt="${esc(i.title)}">`).join('')}</div>`
    : '';

const warningsHtml = ({ bom, hazards, previousHazards, rivers, previousRivers }) =>
  (bom ? `<p><b>${BOM_HEADING}</b></p><div>${bom}</div>` : '') +
  (hazards.length ? `<p><b>${HAZARDS_HEADING}</b></p>${hazardHtml(hazards, previousHazards)}` : '') +
  riverHtml(rivers, previousRivers);

/**
 * The preview and the printed page, laid out like the Word template.
 *
 * @param {object} report  {details, changed, sections: [{name, blocks: [{title, required, html}]}]}
 *   changed: which of the details are new since the previous SITREP
 * @param {object} [opts]
 * @param {number} [opts.current]  section index to highlight (preview only)
 * @param {boolean} [opts.draft=true]  mark what's still missing
 */
export function documentHtml(report, { current = -1, draft = true } = {}) {
  const gap = (text) => (draft ? `<span class="sr-gap">${text}</span>` : '');
  const d = report.details;
  const changed = report.changed || {};
  const red = (text, isNew) => (isNew && text ? `<span class="sr-new">${esc(text)}</span>` : esc(text));
  const cells = (label, key) => `<th>${label}</th><td>${red(d[key], changed[key]) || gap('—')}</td>`;

  const sections = report.sections
    .map((section, i) => {
      let body = printedBlocks(section)
        .map((b) => `${b.title ? `<h3>${red(b.title, b.titleNew)}</h3>` : ''}<div>${b.html}</div>${warningsHtml(b)}${imagesHtml(b.images)}`)
        .join('');
      if (!body && section.blocks.some((b) => b.required)) body = gap('Not written yet');
      const cls = i === current ? ' class="sr-current"' : '';
      return `<section${cls}><h2>${esc(section.name.toUpperCase())}</h2>${body}</section>`;
    })
    .join('');

  const next = nextReportText(d);
  const person = (label, role, roleNew, key) =>
    `<tr><td>${label}: ${red(role, roleNew) || gap('Role')}</td><td>Name:</td>` +
    `<td>${red(d[key], changed[key]) || gap('Name')}</td></tr>`;

  return (
    '<div class="sr-fouo">FOR OFFICIAL USE ONLY</div>' +
    '<div class="sr-masthead"><img src="../templates/sitrep/ses-logo.jpeg" alt="NSW State Emergency Service">' +
    `<div class="sr-title"><h1>${TITLE}</h1><span>${red(whenText(d), changed.when)}</span></div></div>` +
    '<table class="sr-meta">' +
    `<tr>${cells('Event Name', 'eventName')}${cells('Event #', 'eventNumber')}</tr>` +
    `<tr>${cells('Location', 'location')}${cells('Sitrep #', 'sitrepNumber')}</tr></table>` +
    sections +
    (next ? `<p class="sr-next">${red(next, changed.next)}</p>` : '') +
    '<table class="sr-auth"><tr><th colspan="3">AUTHORISATION</th></tr>' +
    person('Prepared By', d.preparedRole, changed.preparedRole, 'preparedName') +
    person('Approved By', 'Incident Controller', false, 'icName') +
    '</table>'
  );
}

export function fileName(details, extension = 'docx') {
  const parts = ['SITREP', details.sitrepNumber, details.eventNumber, details.date].filter(Boolean);
  return `${parts.join(' ').replace(/[\\/:*?"<>|]+/g, '-')}.${extension}`;
}
