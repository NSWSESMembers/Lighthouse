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
  if (title === 'Current Warnings') {
    block.genericLinks = false;
    block.generator = 'warnings';
  }
  if (title === 'Welfare') block.locations = [];
  if (title === 'Control') block.personnel = [{ ...emptyPerson(), role: 'Incident Controller' }];
  // Situation starts with only the current situation; the mission is always in.
  if (sectionIndex === 0) block.include = blockIndex === 0;
  // These two have to be in every plan.
  if (sectionIndex === 1 || title === 'Current Situation') block.locked = true;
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
  const objectives = template.objectives.map(([name, strategies]) => ({ name, strategies: [...strategies] }));
  return { sections, objectives };
}

/** The line under anything mandatory that is empty; '' when nothing is. */
export function needText(fields) {
  const names = fields.filter(Boolean).map((field) => `'${field}'`);
  return names.length ? `You need to fill in ${names.join(', ')}.` : '';
}

// A row is wanted until it is removed, so a blank one still has to be filled.
export const personProblem = ({ role, name }) => needText([!role.trim() && 'Role', !name.trim() && 'Name']);
export const locationProblem = ({ name }) => needText([!name.trim() && 'Location name']);
export const radioProblem = ({ area, channel }) =>
  needText([!area.trim() && 'Division / Sector / HQ', !channel.trim() && 'Radio channel']);
export const contactProblem = (contact) =>
  needText([!contact.name.trim() && 'Name', contactNeedsDetail(contact) && 'Phone or Email']);

/** A contact needs a phone number or an email address. */
export const contactNeedsDetail = (c) => !c.phone.trim() && !c.email.trim();
