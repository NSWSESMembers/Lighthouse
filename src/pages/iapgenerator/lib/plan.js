/*
  The plan as plain data: what a template fills in, what Save draft stores and
  what the preview and exports are built from.
*/

import { DEFAULT_CONTACTS, EXECUTION_INDEX, HINTS, PRIORITIES_TITLE, findTemplate } from './templates.js';

export const emptyRadio = () => ({ area: '', channel: '' });
export const emptyContact = (name = '') => ({ name, phone: '', email: '' });
export const emptyLocation = () => ({ name: '', address: '', hours: '', info: '' });
export const emptyPerson = () => ({ role: '', name: '', phone: '' });

export function textBlock(title = '', html = '', extra = {}) {
  return { kind: 'text', title, html, hint: HINTS[title] || '', include: true, locked: false, custom: false, ...extra };
}

function templateBlock(sectionIndex, blockIndex, [title, html, kind]) {
  const block = textBlock(title, html || '');
  if (kind === 'comms') {
    block.kind = 'comms';
    block.radio = [emptyRadio()];
    block.contacts = DEFAULT_CONTACTS.map((name) => emptyContact(name));
  }
  if (title === 'Welfare') block.locations = [emptyLocation()];
  if (title === 'Control') block.personnel = [{ ...emptyPerson(), role: 'Incident Controller' }];
  // Situation starts with only the current situation; the mission is always in.
  if (sectionIndex === 0) block.include = blockIndex === 0;
  if (sectionIndex === 1) block.locked = true;
  return block;
}

/** @param {string} templateId  @returns {{sections: object[][], objectives: object[]}} */
export function planFromTemplate(templateId) {
  const template = findTemplate(templateId);
  const sections = template.sections.map((blocks, i) => {
    const out = blocks.map((b, j) => templateBlock(i, j, b));
    if (i === EXECUTION_INDEX) out.unshift(textBlock(PRIORITIES_TITLE, '', { kind: 'priorities' }));
    return out;
  });
  if (template.situationGenerator) sections[0][0].generator = 'situation';
  sections.flat().forEach((block) => {
    // null until the page has written it from the settings.
    if (template.settingsWording?.[block.title]) Object.assign(block, { wording: block.title, extra: null });
  });
  const objectives = template.objectives.map(([name, strategies]) => ({ name, strategies: [...strategies] }));
  return { sections, objectives };
}

/** A contact needs a phone number or an email address. */
export const contactNeedsDetail = (c) => !c.phone.trim() && !c.email.trim();
