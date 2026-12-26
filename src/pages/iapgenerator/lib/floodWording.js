/*
  The Storm + Flood template's flood rescue wording, which follows its
  template settings in Control, Command, Mission and Communications.
  `{location}` and `{hq}` are filled in from the Event location wherever they
  are shown.
*/

import { escapeHtml, hqTitle } from './richText.js';

const elsewhere = (s) => s.floodControl === 'Another HQ';
const hqName = (s) => s.floodControlHq.trim();
const controllingHq = (s) => escapeHtml(hqName(s) ? hqTitle(hqName(s)) : '(Controlling HQ)');

/** Control as Storm has it, but set apart from the flood rescues below it. */
export const STORM_CONTROL =
  '<p><b>Storm Operations</b></p><p>The {hq} Incident Controller remains in control of all NSW SES storm operations within {location}. All personnel assigned to storm operations are under the operational and administrative control of the Incident Controller.</p>';

function control(s) {
  const heading = '<p><b>Flood Rescue</b></p>';
  if (s.fraoDeclared !== 'Yes') {
    return `${heading}<p>No Flood Rescue Area of Operations (FRAO) has been declared for the {location} area. All flood rescue incidents are under the control of NSW Police.</p>`;
  }
  const controller = elsewhere(s) ? controllingHq(s) : '{hq}';
  return `${heading}<p>A Flood Rescue Area of Operations (FRAO) has been declared for the {location} area. Flood rescues are under the control of the ${controller} Incident Controller.</p>`;
}

/** Storm's mission statement, and the one for running floods here as well. */
export const STORM_MISSION =
  'The mission is to prepare for, coordinate and control storm response and recovery operations within {location}, in line with the NSW SES State Controller and Incident Controller’s priorities.';
const FLOOD_MISSION =
  'The mission is to prepare for, coordinate and control storm and flood response operations within the NSW SES {hq} Area of Operations, in line with the NSW SES State Controller and Incident Controller’s priorities.';

/**
 * Blocks whose own text the settings replace, by title. Unlike the wording
 * below, one the user has edited is left as it is.
 */
export const FLOOD_TEXT = {
  'Mission statement': (s) => (!elsewhere(s) && s.fraoDeclared === 'Yes' ? FLOOD_MISSION : STORM_MISSION),
};

/** The Command block's own paragraph, and the one that closes it. */
export const SES_COMMAND =
  '<p>All NSW SES Personnel remain under the command of the {hq} Incident Controller and their respective Commanders and Team Leaders.</p>';
export const AGENCY_COMMAND =
  '<p>All support agency personnel will be under the command of their respective agency commanders.</p>';

// Whoever controls the rescues, another HQ's cell commands the SES teams doing them.
const floodCommand = (s) =>
  elsewhere(s)
    ? `<p>All NSW SES Flood Rescue teams are instead under the command of the ${escapeHtml(hqName(s) || '(Controlling HQ)')} Flood Rescue Cell/IMT.</p>`
    : '';

/** The Control and Command blocks as the template starts them: this HQ, no FRAO. */
const DEFAULTS = { floodControl: 'This HQ', floodControlHq: '', fraoDeclared: 'No' };
export const FLOOD_CONTROL_START = STORM_CONTROL + control(DEFAULTS);

/**
 * The part of a block the settings own, by title: `text` says what it is for
 * the settings' values, `place` puts it into the block's own html. The rest of
 * the block, edited or not, is left alone.
 */
export const FLOOD_PARTS = {
  Control: {
    text: control,
    // From the "Flood Rescue" heading to the end of the block.
    place(body, part) {
      const nodes = [...body.children];
      const at = nodes.findIndex((node) => node.textContent.trim() === 'Flood Rescue');
      if (at >= 0) nodes.slice(at).forEach((node) => node.remove());
      body.insertAdjacentHTML('beforeend', part);
    },
  },
  Command: {
    text: floodCommand,
    // Its own paragraph, straight after the first, ahead of the support agencies'.
    place(body, part) {
      [...body.children]
        .filter((node) => node.textContent.includes('Flood Rescue teams are instead under the command'))
        .forEach((node) => node.remove());
      if (body.firstElementChild) body.firstElementChild.insertAdjacentHTML('afterend', part);
      else body.insertAdjacentHTML('beforeend', part);
    },
  },
};

export function placeFloodPart(title, html, part) {
  const { body } = new DOMParser().parseFromString(html || '', 'text/html');
  FLOOD_PARTS[title].place(body, part);
  return body.innerHTML;
}

const ROWS = [
  { list: 'radio', column: 'area', suffix: ' Flood Rescue Radio' },
  { list: 'contacts', column: 'name', suffix: ' Flood Rescue Cell Urgent' },
  { list: 'contacts', column: 'name', suffix: ' Flood Rescue Cell Non-Urgent' },
];

/**
 * The Communications rows for the controlling HQ, left for the channel, phone
 * and email to be filled in. A row is recognised by its suffix; `name` is
 * null when this HQ controls the rescues and there should be no such row.
 */
export function floodRows(s) {
  const hq = s.floodControlHq.trim() || '(Controlling HQ)';
  return ROWS.map((row) => ({ ...row, name: elsewhere(s) ? hq + row.suffix : null }));
}

