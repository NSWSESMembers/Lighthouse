/*
  The IAP's structure and the templates that prefill it.

  A block is [title, html] for rich text, or [title, null, 'comms'] for the
  radio channel and contact lists. `{location}` in the html is replaced by the
  event location until the block is edited.
*/

import {
  AGENCY_COMMAND,
  FLOOD_TEXT,
  FLOOD_WORDING,
  SES_COMMAND,
  STORM_CONTROL,
  STORM_MISSION,
  floodRows,
} from './floodWording.js';

export const EVENT_TYPES = ['Severe Weather', 'Severe Thunderstorm'];

export const SECTIONS = [
  { letter: 'S', name: 'Situation', heading: 'SITUATION', help: 'What is happening now, the weather, the forecast and current warnings.' },
  { letter: 'M', name: 'Mission', heading: 'MISSION', help: 'One sentence the whole operation works towards.' },
  {
    letter: 'E',
    name: 'Execution', heading: 'EXECUTION',
    help: 'The State Controller’s priorities, then the objectives and strategies that deliver the mission.',
  },
  { letter: 'A', name: 'Admin & Logistics', heading: 'ADMINISTRATION & LOGISTICS', help: 'Recordkeeping, welfare, equipment and contractors.' },
  {
    letter: 'C',
    name: 'Command, Control & Comms', heading: 'COMMAND, CONTROL AND COMMUNICATIONS',
    help: 'Who is in control, the chain of command and how teams communicate.',
  },
  { letter: 'S', name: 'Safety', heading: 'SAFETY', help: 'Reporting, medical and fatigue management.' },
];

export const EXECUTION_INDEX = 2;
export const PRIORITIES_TITLE = 'NSW SES State Controller’s Priorities';

export const PRIORITIES = [
  'Safety of our members, safety of all agency members and safety of the community',
  'Timely, relevant, and valid information for the community to make timely and informed decisions relating to their own actions',
  'Collaboration with community, government, and across incident management and emergency management',
  'Protection of critical infrastructure and community assets',
  'Seamless transition from response to recovery',
];

export const HINTS = {
  'Current Situation': 'What has happened so far and where',
  'Current Weather': 'Current BoM observations',
  'Situation Forecast': 'BoM forecast for the next operational period',
  'Warnings Current': 'Current Severe Weather and Flood warnings',
};

// `{location}` here becomes the Event location, and follows it (see the VM).
export const DEFAULT_CONTACTS = ['{location} ICC'];
export const contactName = (name, location) => name.replace('{location}', location).trim();

/* The wording below follows the Storm IAP Word template. */
const list = (...items) => `<ul>${items.map((item) => `<li>${item}</li>`).join('')}</ul>`;
const BESAFE = '<b>1800 737 647</b>';

const REPORTING = list(
  `Safety issues are to be reported via the Chain of Command to the IMT, including the reporting of any incidents, misses or near hits to the NSW SES beSafe on ${BESAFE}`,
  'Supporting agencies are to follow their internal processes, and are to report and escalate any incidents to the {hq} Incident Controller through the agency’s liaison officer.',
  'Should any member be injured or require medical treatment, the IMT must be informed as soon as possible. In the case of life-threatening injuries, dial 000.',
);
const FATIGUE =
  '<ul><li>All Members should adhere to their agency’s Fatigue Management Procedure. Where possible, the IMT should monitor and manage member fatigue during prolonged operational events.</li>' +
  '<li>Any variance from the below Fatigue Management Procedure guidelines must be approved by the Incident Controller after a risk assessment has been undertaken:' +
  list(
    'Members should not work in excess of 12 hours (excluding meal breaks) within a 24 hour period.',
    'Members should have a minimum of a 12 hour rest period between consecutive shifts.',
    'Members should not work in excess of 50 hours within a 7 day period. Exceptional circumstances must be logged via beSafe, in line with the Fatigue Management Procedure.',
  ) +
  '</li></ul>';
const COMMS = ['Communications', null, 'comms'];
const SITUATION = ['Current Situation', 'Current Weather', 'Situation Forecast', 'Warnings Current'];

const blank = {
  id: 'blank',
  name: 'Blank SMEACS',
  description: 'The six headings with the standard reporting and fatigue wording.',
  sections: [
    SITUATION.map((title) => [title, '']),
    [['Mission statement', '']],
    [],
    [['Recordkeeping', ''], ['Welfare', ''], ['Equipment', '']],
    [['Control', ''], ['Command', ''], COMMS],
    [['Reporting & Incidents', REPORTING], ['Fatigue Management', FATIGUE]],
  ],
  objectives: [],
};

const storm = {
  id: 'storm',
  name: 'Storm',
  description: 'Storm and water damage response template.',
  // Current Situation can be written from Beacon's incident numbers.
  situationGenerator: true,
  // Shown under the template choice, saved in the data file. Each is
  // {key, label, type: 'text' | 'checkbox' | 'choice' |
  // 'hq' (a name, with a Beacon search), value: the starting
  // value}, plus `options` for a choice and, to show one only for a certain
  // answer to another, `showWhen: {key, value}`.
  settings: [],
  sections: [
    SITUATION.map((title, i) => [title, i ? '' : 'Storm activity across {location}.']),
    [
      ['Mission statement', STORM_MISSION],
    ],
    [],
    [
      [
        'Recordkeeping',
        'BEACON is to be used to record all information related to an incident. Where possible, before and after photos should be taken and attached to the relevant Beacon Incident.',
      ],
      [
        'Welfare',
        list(
          'Teams are to coordinate welfare breaks with the IMT.',
          'Teams deployed in the field are to ensure they take an adequate supply of water for each person.',
        ),
      ],
      [
        'Equipment',
        list(
          'All teams are to deploy fully equipped to undertake the designated tasks. Teams are responsible for re-stocking vehicles at the end of the shift or when handing off to the next shift. Any deficiencies should be reported to the IMT or Unit Leadership.',
          'Any damage to equipment or diminishing stores of consumables should be reported to the IMT.',
        ),
      ],
      [
        'Engagement of Contractors',
        list(
          'If the engagement of contractors is required, teams are to inform the IMT who will review, and organise the required contractors, in line with NSW SES Policies &amp; Procedures. Sufficient notes should be logged against the incident in Beacon to outline the required services and justification.',
        ),
      ],
    ],
    [
      [
        'Control',
        'The {hq} Incident Controller remains in control of all NSW SES Operations within {location}. All personnel are under the operational and administrative control of the Incident Controller.',
      ],
      ['Command', SES_COMMAND + AGENCY_COMMAND],
      COMMS,
    ],
    [
      ['Reporting & Incidents', REPORTING],
      ['Fatigue Management', FATIGUE],
    ],
  ],
  objectives: [
    [
      'Ensure the safety of the community',
      [
        'Ensure the availability of emergency response crews at all times to undertake any life-threatening or immediate/priority tasking.',
        'Triage and prioritise incidents that pose a risk to life or of significant property damage.',
      ],
    ],
    [
      'Liaise with Key Stakeholders and the Community',
      [
        'Maintain effective communications with Local Government, the LEMO, LEOCON and other supporting agencies.',
        'Maintain a social media presence and provide updates to the community of the current situation.',
        'Advise the NSW Police, the Traffic Management Centre and where applicable Local Government of all road closures and relevant traffic conditions.',
        'Effectively liaise with supporting agencies and local government to mitigate and remediate actual and potential risks to the community.',
      ],
    ],
  ],
};
// The same as Storm for now: give it its own wording here as it differs.
const sub = (...items) => `<ol>${items.map((item) => `<li>${item}</li>`).join('')}</ol>`;
const FLOOD_OBJECTIVE = [
  'Management of Local Flood Rescue Response',
  [
    'Ensure appropriate Flood Rescue resourcing.' +
      sub(
        'Operational Pre-positioning of Flood Rescue Teams to ensure a rapid response as approved by the Local Commander.',
        'Maintaining awareness of Flood Rescue resources in Cluster and neighbouring units.',
        'Liaising with NSW Police and requesting inter-agency rescue resources where required.',
      ),
    'Conducting operations in line with the NSW SES Flood Rescue Operations Policies, Procedures and Manuals.',
    'Liaising with stakeholders and the community to mitigate and remediate the risk of flood related incidents.' +
      sub(
        'Organising the closure of flood affected roads by NSW Police, Transport NSW and Local Government.',
        'Organising the relevant road authority to undertake emergency road maintenance (e.g. drain clearing).',
        'Utilising Media to relay standard SES public information methods and where required, specific messages.',
      ),
  ],
];

const stormFlood = {
  ...storm,
  id: 'storm-flood',
  name: 'Storm + Flood',
  description: 'Storm and flood response template.',
  // Extra wording under these blocks, rewritten when the settings change.
  settingsWording: FLOOD_WORDING,
  // Blocks' own text that changes with them.
  settingsText: FLOOD_TEXT,
  sections: storm.sections.map((blocks) =>
    blocks.map((block) => {
      if (block[0] === 'Control') return ['Control', STORM_CONTROL];
      // The rest of Command comes from the settings wording.
      return block[0] === 'Command' ? ['Command', SES_COMMAND] : block;
    }),
  ),
  objectives: [FLOOD_OBJECTIVE, ...storm.objectives],
  // And these rows in Communications.
  settingsRows: floodRows,
  settings: [
    {
      key: 'floodControl',
      label: 'Flood Incident Control - who is controlling flood rescue incidents?',
      type: 'choice',
      options: ['This HQ', 'Another HQ'],
      value: 'This HQ',
    },
    {
      key: 'floodControlHq',
      label: 'Controlling HQ',
      type: 'hq',
      value: '',
      placeholder: 'Search for a zone or unit HQ',
      showWhen: { key: 'floodControl', value: 'Another HQ' },
    },
    { key: 'fraoDeclared', label: 'FRAO Declared', type: 'choice', options: ['Yes', 'No'], value: 'No' },
  ],
};
export const LOCAL_TEMPLATES = [storm, stormFlood];
export const BLANK_TEMPLATE = blank;
export const findTemplate = (id) => [blank, ...LOCAL_TEMPLATES].find((t) => t.id === id);
