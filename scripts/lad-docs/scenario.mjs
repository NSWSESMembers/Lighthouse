/*
  Deterministic demo scenario for the LAD (tasking) page.

  Structure mirrors real Beacon payloads (captured with fetch-samples.mjs,
  October 2026); every *value* here is invented -- unit, people, callsigns,
  ids, phone numbers, plates and street names are all fake. Coordinates sit
  in western Sydney purely so the basemap looks plausible.

  Beacon timestamps carry no offset ("YYYY-MM-DDTHH:mm:ss", NSW local time),
  so the harness pins the browser to Australia/Sydney and this module emits
  local Sydney time. All times are relative to `now` so the page's
  date-window filters always admit them.
*/

import { photoList } from './photos.mjs';

const TZ = 'Australia/Sydney';

/** Beacon-style offset-free local timestamp, `hoursAgo` before `now`. */
function beaconTime(now, hoursAgo = 0) {
  const d = new Date(now.getTime() - hoursAgo * 3600 * 1000);
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-AU', {
      timeZone: TZ, hourCycle: 'h23',
      year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
    }).formatToParts(d).map((x) => [x.type, x.value]),
  );
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:${p.second}`;
}

export const HQ = {
  Id: 9001,
  Code: 'DEM',
  Name: 'Demo City',
  Latitude: -33.8150,
  Longitude: 151.0010,
  EntityTypeId: 1,
  HeadquartersStatusTypeId: 1,
  ParentEntity: { Id: 9000, Code: 'DMZ', Name: 'Demo Zone' },
  AriaCodeType: { Id: 1, Name: 'Not Applicable', Description: null },
  AriaCode: null,
  CadCode: 'SES999',
};

const TEAM_STATUS = {
  Standby: { Id: 1, Name: 'Standby', Description: null },
  OnAlert: { Id: 2, Name: 'OnAlert', Description: null },
  Activated: { Id: 3, Name: 'Activated', Description: null },
};
const TEAM_TYPE_FIELD = { Id: 1, Name: 'Field', Description: null };

const JOB_STATUS = {
  New: { Id: 1, Name: 'New', Description: 'New' },
  Active: { Id: 2, Name: 'Active', Description: 'Active' },
  Tasked: { Id: 4, Name: 'Tasked', Description: 'Tasked' },
  Referred: { Id: 5, Name: 'Referred', Description: 'Referred' },
};
const PRIORITY = {
  Rescue: { Id: 1, Name: 'Rescue', Description: 'Rescue' },
  Immediate: { Id: 2, Name: 'Immediate', Description: 'Immediate Response' },
  Priority: { Id: 3, Name: 'Priority', Description: 'Priority Response' },
  General: { Id: 4, Name: 'General', Description: 'General Response' },
};
const JOB_TYPE = {
  Storm: { ParentId: 1, ROGSCategory: 'Storm & Cyclones', Id: 1, Name: 'Storm', Description: 'Storm' },
  Support: { ParentId: 2, ROGSCategory: 'Other', Id: 2, Name: 'Support', Description: 'Support' },
  FR: { ParentId: 5, ROGSCategory: 'Flood', Id: 4, Name: 'FR', Description: 'Flood Rescue' },
};
// JobTeamStatusType ids (utils/enum.js)
const TASKING_STEPS = [
  [1, 'Tasked'], [3, 'Enroute'], [4, 'Onsite'], [5, 'Offsite'],
];

// Storm-damage tags (tag group 5 shape: {Id, Name, TagGroupId, Description}).
const TAGS = {
  BranchDown: { Id: 9134, Name: 'Branch Down', TagGroupId: 5, Description: null },
  TreeOnHouse: { Id: 9135, Name: 'Tree on House', TagGroupId: 5, Description: null },
  RoofLeak: { Id: 9136, Name: 'Roof Leak', TagGroupId: 6, Description: null },
};

// Ops-log tag groups, as the Ops/Radio Log modal lists them: 2 Contact Types,
// 3 Contact Methods, 4 Entry Purpose, 27 Action Items (the action-required
// ones). Names follow Beacon's vocabulary; ids are fake, except the ones
// tagFactory.js keys an icon off (TagIconsOverride) -- those keep that id so
// the pills render with the same icon as in Beacon, and Radio (6) is what the
// radio log auto-selects.
const ICON_TAG_IDS = {
  Ambulance: 11, FRNSW: 13, Police: 10, SES: 15,
  ICEMS: 420, 'Phone Call': 2, Radio: 6,
  Incoming: 256, Outgoing: 257,
};
const opsTagGroup = (groupId, firstId, names) =>
  names.map((Name, i) => ({ Id: ICON_TAG_IDS[Name] ?? firstId + i, Name, TagGroupId: groupId, Description: null }));

const OPS_TAG_GROUPS = {
  2: opsTagGroup(2, 9300, [
    'Ambulance', 'Arborist', 'BOM', 'Contractor', 'Council', 'Crane/EWP', 'Electricity', 'FRNSW',
    'Gas', 'HAZMAT', 'Incident Contact', 'NPWS', 'Other', 'Police', 'Recon', 'Resident',
    'RFS', 'RMS', 'SES', 'Telco', 'TMC', 'Water',
  ]),
  3: opsTagGroup(3, 9230, ['Email', 'Face-to-Face', 'Fax', 'ICEMS', 'Phone Call', 'Printed', 'Radio', 'SMS']),
  4: opsTagGroup(4, 9400, [
    'All Capabilities', 'Backdated', 'CFR', 'Flood/Storm', 'FR In Water', 'FR On Water', 'GLR',
    'Incoming', 'Information', 'Outgoing', 'RCR', 'Support', 'Unavailability', 'Update', 'VR',
  ]),
  27: opsTagGroup(27, 9270, [
    'Awaiting Update', 'Call Made', 'Call Needed', 'Further Action Required', 'Handover', 'Media',
    'Not SES Incident', 'Ready To Task', 'Referral Required', 'Reopened', 'Retrieve Equipment',
    'Teams Complete', 'Untasked', 'Welfare Check',
  ]),
};
const opsTag = (groupId, name) => OPS_TAG_GROUPS[groupId].find((t) => t.Name === name);

// The ops-log tags the fixture entries below use.
const OPS_TAGS = {
  FurtherAction: opsTag(27, 'Further Action Required'),
  CallMade: opsTag(27, 'Call Made'),
  PhoneCall: opsTag(3, 'Phone Call'),
};

// Ops log entries: [jobIndex, subject, text, tagKeys, hoursAgo, actionRequired]
// Job 1 has the same action tag twice (shows as "x2"); job 6 is tasked, so
// its action shows in the team's tasking list too.
const OPS_LOG_SPECS = [
  [1, 'Caller update', 'Caller advises water now reaching second bedroom.', ['PhoneCall', 'FurtherAction'], 0.5, true],
  [1, 'Neighbour report', 'Neighbour reports tiles still lifting in the wind.', ['FurtherAction'], 0.35, true],
  [6, 'Callback', 'Owner asked for a callback once a team is en route.', ['PhoneCall', 'CallMade'], 1.6, true],
  [3, 'Welfare', 'Occupants relocated to front room, no injuries.', ['PhoneCall'], 1.2, false],
];

// Per-job extras, keyed by job index. Job 6 (2610-1207) shows every
// indicator under its ID: photos, an outstanding action and the ICEMS icon.
// The ICEMS id is a placeholder (no real ICEMS sample captured yet); it only
// surfaces as the icon's tooltip.
const PHOTO_COUNTS = { 6: 3 };
const ICEMS_IDS = { 6: 'DEMO-ICEMS-0042' };

// ICEMS incident detail (Icems/incidents/{id}). NOTE: no real sample could be
// captured (trainbeacon has no ICEMS), so this holds only the fields our code
// reads -- AgenciesInvolved[].Name/AgencyStatusId/ResourceStatusId (see
// Job.icemsAgencies) -- not Beacon's full structure. Status ids come from
// utils/enum.js (IncidentAgenciesInvolvedStatus / ResourceStatus).
const ICEMS_INCIDENTS = {
  'DEMO-ICEMS-0042': {
    AgenciesInvolved: [
      { Name: 'NSWPF', AgencyStatusId: 3, ResourceStatusId: 4 },  // Responded, On Scene
      { Name: 'ASNSW', AgencyStatusId: 3, ResourceStatusId: 1 },  // Responded, En Route
      { Name: 'FRNSW', AgencyStatusId: 1, ResourceStatusId: null }, // Requested
    ],
  },
};

const PEOPLE = [
  ['Alex', 'Nguyen'], ['Sam', 'Patel'], ['Jordan', 'Smith'], ['Casey', 'Brown'], ['Riley', 'Wilson'],
  ['Morgan', 'Taylor'], ['Jamie', 'Lee'], ['Taylor', 'Martin'], ['Drew', 'White'], ['Quinn', 'Harris'],
  ['Avery', 'Clark'], ['Parker', 'Lewis'], ['Harper', 'Walker'], ['Skyler', 'Hall'], ['Reese', 'Young'],
  ['Hayden', 'King'], ['Emerson', 'Wright'], ['Finley', 'Scott'],
];

// Fictional streets/localities at plausible western-Sydney coordinates.
// [streetNumber, street, locality, postcode, lat, lng]
const ADDRESSES = [
  ['12', 'Wattle Cres', 'DEMO CITY', '2999', -33.8136, 151.0034],
  ['48', 'Banksia Rd', 'DEMO RIVER', '2998', -33.8131, 151.0303],
  ['7', 'Lilly Pilly Pl', 'DEMO HEIGHTS', '2997', -33.7963, 151.0244],
  ['103', 'Ironbark Ave', 'NORTH DEMO CITY', '2996', -33.7953, 151.0105],
  ['22', 'Grevillea St', 'NORTH DEMO CITY', '2996', -33.8030, 151.0016],
  ['5', 'Waratah Lane', 'DEMO PARK', '2999', -33.8197, 151.0083],
  ['66', 'Kurrajong Rd', 'DEMOVILLE', '2995', -33.8318, 151.0089],
  ['14', 'Tea Tree Cl', 'DEMO RIVER', '2998', -33.8165, 151.0226],
  ['31', 'Bottlebrush Dr', 'DEMO HILLS', '2994', -33.8018, 151.0381],
  ['9', 'Blackbutt St', 'DEMO WEST', '2993', -33.8366, 150.9926],
  ['77', 'Coolabah Way', 'DEMO NORTH', '2992', -33.7845, 150.9933],
  ['2', 'Mallee Ct', 'DEMO FLATS', '2991', -33.8197, 151.0242],
  ['150', 'Paperbark Pde', 'DEMO CITY', '2999', -33.8099, 150.9989],
  ['40', 'Saltbush Rd', 'DEMO WEST', '2993', -33.8051, 150.9719],
];

// [statusKey, priorityKey, typeKey, situation, hoursAgo, tags]
const JOB_SPECS = [
  ['New', 'Immediate', 'Storm', 'Tree fallen across roof, residents inside', 0.3, ['TreeOnHouse']],
  ['New', 'Priority', 'Storm', 'Leaking roof, water entering bedroom', 0.6, ['RoofLeak']],
  ['New', 'General', 'Storm', 'Branch down in front yard, blocking driveway', 1.1, ['BranchDown']],
  ['Active', 'Priority', 'Storm', 'Ceiling sagging under water load', 1.5, ['RoofLeak']],
  ['Active', 'General', 'Storm', 'Fence down, dog contained', 2.2, []],
  ['Tasked', 'Immediate', 'Storm', 'Tree on car, no persons trapped', 0.9, ['BranchDown']],
  ['Tasked', 'Priority', 'Storm', 'Multiple tiles dislodged, rain forecast', 1.8, ['RoofLeak']],
  ['Tasked', 'Priority', 'Storm', 'Gutter collapsed, water into wall cavity', 2.6, []],
  ['Tasked', 'General', 'Storm', 'Tarp blown off previous repair', 3.4, ['RoofLeak']],
  ['Tasked', 'Rescue', 'FR', 'Vehicle in floodwater, occupant on roof', 0.4, []],
  ['Active', 'General', 'Support', 'Sandbag request for low-lying property', 4.1, []],
  ['Referred', 'General', 'Storm', 'Power line down across footpath', 2.9, []],
  ['New', 'General', 'Storm', 'Large tree limb overhanging neighbour', 0.2, ['BranchDown']],
  ['Active', 'Immediate', 'Storm', 'Window smashed by debris, elderly occupant', 0.7, []],
];

// [callsign, statusKey, memberCount, taskedJobIndexes, radioAssetName, assetOffset]
// Assets match teams by callsign (utils/assetTeamMatching.js). DEM03's radio
// is deliberately named differently so the "unmatched team" and "unmatched
// asset" states both appear. DEM06 is Standby, so it's hidden by the default
// team status filter (Activated only).
const TEAM_SPECS = [
  ['DEM01', 'Activated', 3, [5, 6], 'DEM01', [0.004, -0.003]],
  ['DEM02', 'Activated', 4, [7], 'DEM02', [-0.006, 0.004]],
  ['DEM03', 'Activated', 2, [8], 'DEM21', [0.002, 0.008]],
  ['DEM04', 'Activated', 3, [9], 'DEM04', [-0.003, -0.006]],
  ['DEM05', 'Activated', 3, [], null, null],
  ['DEM06', 'Standby', 2, [], null, null],
];

// Satellite tracker fields on a ResourceLocations/Radio feature. All null for
// a radio without a tracker; ids are invented.
function satellite({ n, lat, lng, seen, cls, status, battery } = {}) {
  if (!n) {
    return {
      satelliteId: null, satelliteBattery: null, satelliteLatitude: null, satelliteLongitude: null,
      satelliteClass: null, satelliteEquipmentId: null, satelliteLocationLastUpdated: null,
      satelliteClassType: null, satelliteStatus: null,
    };
  }
  return {
    satelliteId: `0-99001${String(n).padStart(2, '0')}`,
    satelliteBattery: battery,
    satelliteLatitude: lat,
    satelliteLongitude: lng,
    satelliteClass: cls,
    satelliteEquipmentId: String(99100000 + n),
    satelliteLocationLastUpdated: seen,
    satelliteClassType: cls,
    satelliteStatus: status,
  };
}

// Person shape as seen on CreatedBy/LastModifiedBy.
function person(i) {
  const [first, last] = PEOPLE[i % PEOPLE.length];
  return {
    Id: 50001 + i,
    FirstName: first,
    LastName: last,
    FullName: `${first} ${last}`,
    Gender: i % 2,
    RegistrationNumber: String(40000001 + i),
  };
}

// Accreditations for team members, a repeating mix so teams differ. Same shape
// as Beacon's PersonCapabilityTags; the ids are invented.
const CAPABILITY_TAGS = {
  'SWDH-ACC': 'Storm and Water Damage (Heights) Operator',
  'SWDG-ACC': 'Storm and Water Damage (Ground) Operator',
  'CL1-ACC': 'Chainsaw Level 1 (Cross cut) Operator',
  'DRL1-ACC': 'Driver Authorisation Level 1',
  'FRL1-ACC': 'Land based Flood Rescue Operator (FRL1)',
  'FTL-ACC': 'Field Team leader',
};
const MEMBER_CAPABILITIES = [
  ['FTL-ACC', 'SWDH-ACC', 'SWDG-ACC', 'CL1-ACC', 'DRL1-ACC'],
  ['SWDG-ACC', 'DRL1-ACC'],
  ['SWDH-ACC', 'SWDG-ACC', 'FRL1-ACC'],
  ['SWDG-ACC', 'CL1-ACC'],
  [],
];
const memberPerson = (i) => ({
  ...person(i),
  PersonCapabilityTags: MEMBER_CAPABILITIES[i % MEMBER_CAPABILITIES.length].map((Name) => ({
    Id: 9000 + Object.keys(CAPABILITY_TAGS).indexOf(Name),
    Name,
    TagGroupId: 49,
    Description: CAPABILITY_TAGS[Name],
  })),
});

const OPERATOR = person(17);
const fakePhone = (i) => `0491 570 ${String(100 + i).slice(-3)}`; // ACMA fictional-use range

// Extra incidents for benchmarks (`jobCount` above JOB_SPECS.length): the
// specs repeated, scattered up to ~15 km around the demo addresses by a fixed
// pseudo-random sequence, so every run gets the same map.
function benchJobSpecs(count) {
  const rand = seeded(12345);
  return Array.from({ length: Math.max(0, count - JOB_SPECS.length) }, (_, k) => ({
    spec: JOB_SPECS[k % JOB_SPECS.length],
    offset: [(rand() - 0.5) * 0.27, (rand() - 0.5) * 0.32],
  }));
}

// A fixed pseudo-random sequence, so scaled scenarios are the same every run.
function seeded(seed) {
  return () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
}

// Extra teams for benchmarks (`teamCount` above TEAM_SPECS.length):
// [callsign, statusKey, memberCount]. Mostly Activated, like a busy HQ; every
// 10th is Standby and the one before it On Alert, so the team status filter
// has something to hide.
function benchTeamSpecs(count) {
  return Array.from({ length: Math.max(0, count - TEAM_SPECS.length) }, (_, k) => [
    `DEM${100 + k}`,
    k % 10 === 9 ? 'Standby' : k % 10 === 8 ? 'OnAlert' : 'Activated',
    2 + (k % 4),
  ]);
}

// Capabilities as the prod radio feed gives them (see components/asset_icon.js);
// vessels carry their class instead ("Class N"), and some radios have none.
const BENCH_CAPABILITIES = ['Storm', 'General Purpose', 'Light Rescue', 'Medium Rescue', 'Heavy Rescue',
  'Command', 'Logistics', 'High Clearance', 'Support', 'Light Storm', 'Community First Responder', null];
// Invented unit codes for the extra (unmatched) radios, like a statewide feed.
const BENCH_UNITS = ['QAB', 'QCD', 'QEF', 'QGH', 'QIJ', 'QKL', 'QMN', 'QOP', 'QRS', 'QTU', 'QVW', 'QXY'];

/**
 * Scaling for benchmarks and for reproducing problems at prod size. Each
 * count is a total, and anything at or below the hand-written fixtures adds
 * nothing (so screenshots and checks never change):
 *  - `jobCount`: incidents (14 hand-written).
 *  - `teamCount`: teams (6 hand-written). Extra Activated teams take taskings
 *    on the extra Tasked/Active incidents, so they need `jobCount` too.
 *  - `assetCount`: radio assets (5 hand-written). Some extras carry the extra
 *    teams' callsigns (matched); the rest are unmatched and spread across the
 *    region, like the statewide feed (about 2,300 assets in prod). Each feed
 *    request moves a share of the extras and updates their last-seen time.
 * The ops log, telematics and aircraft stay as they are.
 */
export function buildScenario(now = new Date(), { jobCount = JOB_SPECS.length, teamCount = TEAM_SPECS.length, assetCount = 0 } = {}) {
  const t = (hoursAgo) => beaconTime(now, hoursAgo);

  const specs = [
    ...JOB_SPECS.map((spec) => ({ spec, offset: [0, 0] })),
    ...benchJobSpecs(jobCount),
  ];
  const jobs = specs.map(({ spec: [status, prio, type, situation, hoursAgo, tagKeys], offset }, i) => {
    const [num, street, locality, postcode, baseLat, baseLng] = ADDRESSES[i % ADDRESSES.length];
    const lat = +(baseLat + offset[0]).toFixed(5);
    const lng = +(baseLng + offset[1]).toFixed(5);
    const caller = person(i + 5);
    // Every other incident has a separate on-site contact, so the expanded
    // view's "Called By" line shows; the rest have the caller as the contact.
    const contact = i % 2 ? person(i + 10) : null;
    const received = t(hoursAgo);
    const history = [{ Type: 1, Name: 'New', Description: 'New', Timelogged: received, CreatedOn: received, CreatedBy: OPERATOR }];
    if (status !== 'New') {
      const at = t(Math.max(0.05, hoursAgo - 0.1));
      history.push({ Type: JOB_STATUS[status].Id, Name: status, Description: status, Timelogged: at, CreatedOn: at, CreatedBy: OPERATOR });
    }
    return {
      Id: 70000 + i,
      Identifier: `2610-${String(1201 + i).padStart(4, '0')}`,
      Sequence: 1201 + i,
      FloodAssistanceJob: false,
      ReferringAgency: null,
      ReferringAgencyReference: null,
      EmergencyOrder: null,
      SituationOnScene: situation,
      EvacuationRequired: false,
      PeopleInundated: 0,
      PeopleExtricated: 0,
      PeopleEvacuated: 0,
      CreatedOn: received,
      CreatedBy: OPERATOR,
      CallerFirstName: caller.FirstName,
      CallerLastName: caller.LastName,
      ICEMSIncidentIdentifier: ICEMS_IDS[i] ?? null,
      ContactCalled: !contact,
      CallerPhoneNumber: fakePhone(i),
      ContactFirstName: contact?.FirstName ?? null,
      ContactLastName: contact?.LastName ?? null,
      ContactPhoneNumber: contact ? fakePhone(i + 50) : null,
      EntityAssignedTo: { ...HQ },
      LGA: 'Demo City Council',
      Sector: null,
      JobPriorityType: PRIORITY[prio],
      TaskingCategory: 0,
      JobType: JOB_TYPE[type],
      JobStatusType: JOB_STATUS[status],
      Tags: tagKeys.map((k) => ({ ...TAGS[k], CreatedOn: '2015-01-01T00:00:00', CreatedBy: 1 })),
      Address: {
        GnafId: `GADEMO${String(700000 + i)}`,
        Latitude: lat,
        Longitude: lng,
        Type: null,
        Flat: null,
        Level: null,
        StreetNumber: num,
        Street: street,
        Locality: locality,
        PostCode: postcode,
        PrettyAddress: `${num} ${street}, ${locality} NSW ${postcode}`,
        AdditionalAddressInfo: null,
      },
      LastModified: history[history.length - 1].Timelogged,
      LastModifiedBy: OPERATOR,
      JobStatusTypeHistory: history,
      PermissionToEnterPremises: true,
      HowToEnterPremises: null,
      Event: {
        Id: 3001, Name: 'Demo Storm Event', Identifier: 'EVT-DEMO-01', Description: 'Severe storm, Demo Zone',
        District: 'Demo Zone', StartTime: t(12), EndTime: null,
      },
      JobReceived: received,
      Reconnoitered: false,
      AgenciesPresent: [],
      FloodAssistance: null,
      Type: JOB_TYPE[type].Name,
      PrintCount: 0,
      Categories: [],
      Frao: null,
      Locked: false,
    };
  });

  // Ops log entries (OperationsLog/search shape). j may be null (no incident).
  const opsLogRow = (id, j, subject, text, tags, at, actionRequired) => ({
    Id: id,
    JobLabel: j ? j.Identifier : null,
    JobId: j ? j.Id : null,
    EventLabel: j ? j.Event.Identifier : null,
    EventId: j ? j.Event.Id : null,
    Entity: { ...HQ },
    Important: false,
    Position: null,
    Subject: subject,
    Text: text,
    Restricted: false,
    ActionRequired: actionRequired,
    ActionReminder: null,
    ReadOnly: false,
    TalkgroupId: null,
    TalkgroupLabel: null,
    TalkgroupRequestId: null,
    TalkgroupRequestLabel: null,
    TimeLogged: at,
    Tags: tags.map((tag) => ({ ...tag, CreatedOn: '2015-01-01T00:00:00', CreatedBy: 1 })),
    CreatedOn: at,
    CreatedBy: OPERATOR,
    ICEMSIncidentIdentifier: null,
  });
  const opsLog = OPS_LOG_SPECS.map(([ji, subject, text, tagKeys, hoursAgo, actionRequired], i) =>
    opsLogRow(41000 + i, jobs[ji], subject, text, tagKeys.map((k) => OPS_TAGS[k]), t(hoursAgo), actionRequired));
  // What Beacon reports as a job's outstanding action tags: the group-27
  // tags on its unresolved action-required entries.
  const actionTagsByJob = new Map();
  opsLog.filter((e) => e.ActionRequired).forEach((e) => {
    const tags = e.Tags.filter((g) => g.TagGroupId === 27).map(({ Id, Name, TagGroupId, Description }) => ({ Id, Name, TagGroupId, Description }));
    actionTagsByJob.set(e.JobId, [...(actionTagsByJob.get(e.JobId) || []), ...tags]);
  });

  // The slimmer job shape Beacon embeds inside a tasking.
  const taskingJob = (j) => ({
    Id: j.Id,
    Identifier: j.Identifier,
    ICEMSIncidentIdentifier: j.ICEMSIncidentIdentifier,
    TypeId: j.JobType.Id,
    Type: j.Type,
    CallerName: `${j.CallerFirstName} ${j.CallerLastName}`,
    CallerNumber: j.CallerPhoneNumber,
    ContactName: j.ContactFirstName && `${j.ContactFirstName} ${j.ContactLastName}`,
    ContactNumber: j.ContactPhoneNumber,
    PermissionToEnterPremises: j.PermissionToEnterPremises,
    HowToEnterPremises: null,
    JobReceived: j.JobReceived,
    JobPriorityType: j.JobPriorityType,
    JobStatusType: j.JobStatusType,
    JobType: j.JobType,
    EntityAssignedTo: j.EntityAssignedTo,
    LGA: j.LGA,
    Address: j.Address,
    Tags: j.Tags,
    TaskingCategory: 0,
    SituationOnScene: j.SituationOnScene,
    EventId: j.Event.Id,
    PrintCount: 0,
    ActionRequiredTags: actionTagsByJob.get(j.Id) || [],
    Categories: [],
    InFrao: false,
    ImageCount: PHOTO_COUNTS[j.Id - 70000] || 0,
  });

  let memberSeq = 0;
  const teams = TEAM_SPECS.map(([callsign, status, memberCount, jobIdx], i) => ({
    Id: 80000 + i,
    Callsign: callsign,
    VehicleType: null,
    VehicleRegistration: null,
    // Spread so the time-in-status pill shows blue, yellow (10h) and red (12h).
    TeamStatusStartDate: t([3, 4, 10.5, 13, 0.5, 14][i]),
    ReadyToReTask: t(-1),
    CreatedAt: { ...HQ },
    AssignedTo: { ...HQ },
    Sector: null,
    TeamStatusType: TEAM_STATUS[status],
    TeamType: TEAM_TYPE_FIELD,
    // NOTE: the captured sample team had no members, so this element shape
    // (TeamLeader + Person) is taken from models/Team.js, not from Beacon.
    Members: Array.from({ length: memberCount }, (_, m) => ({ TeamLeader: m === 0, Person: memberPerson(memberSeq++) })),
    Resources: [],
    Tags: [],
    Capabilities: [],
    TaskedJobCount: jobIdx.length,
    IsDeleted: false,
  }));

  // Extra teams: Activated ones (two in three) take up to two of the extra
  // Tasked/Active incidents each, the first under way, until they run out.
  const freeJobs = specs.map((x, i) => i).filter((i) => i >= JOB_SPECS.length && ['Tasked', 'Active'].includes(specs[i].spec[0]));
  const benchTeams = benchTeamSpecs(teamCount).map(([callsign, status, memberCount], k) => {
    const jobIdx = status === 'Activated' && k % 3 !== 2 ? freeJobs.splice(0, 2) : [];
    return [callsign, status, memberCount, jobIdx];
  });
  benchTeams.forEach(([callsign, status, memberCount, jobIdx], k) => {
    const i = TEAM_SPECS.length + k;
    teams.push({
      ...teams[0],
      Id: 80000 + i,
      Callsign: callsign,
      TeamStatusStartDate: t(1 + (k % 12) * 0.5),
      TeamStatusType: TEAM_STATUS[status],
      Members: Array.from({ length: memberCount }, (_, m) => ({ TeamLeader: m === 0, Person: memberPerson(memberSeq++) })),
      TaskedJobCount: jobIdx.length,
    });
  });

  // The thin team shape Beacon embeds inside a tasking.
  const taskingTeam = (tm) => ({
    Id: tm.Id,
    Callsign: tm.Callsign,
    CreatedAtId: tm.CreatedAt.Id,
    TeamTypeId: tm.TeamType.Id,
    CurrentStatusId: tm.TeamStatusType.Id,
    Members: tm.Members,
    IsDeleted: false,
  });

  const taskings = [];
  // A tasking row: `reached` = how many TASKING_STEPS are done, at stepTimes.
  // `est` = { eta, etc } in minutes from now (negative = already past).
  const taskingRow = (tm, j, sequence, reached, stepTimes, est = {}) => {
    const history = TASKING_STEPS.slice(0, reached).map(([id, name], k) => ({
      Type: id, Name: name, Description: name, TimeLogged: stepTimes[k], EstimatedCompletion: null,
      CreatedOn: stepTimes[k], CreatedBy: OPERATOR,
    }));
    const [curId, curName] = TASKING_STEPS[reached - 1];
    const stamp = (k) => (k < reached ? stepTimes[k] : null);
    return {
      Id: 90000 + taskings.length,
      CurrentStatus: curName,
      CurrentStatusTime: stepTimes[reached - 1],
      CurrentStatusId: curId,
      EstimatedStatusEndTime: null,
      Enroute: stamp(1),
      // ETA: the arrival time once onsite, else the estimate given on Enroute.
      EnrouteEstimatedCompletion: reached > 2 ? stepTimes[2] : reached === 2 && est.eta != null ? t(-est.eta / 60) : null,
      Onsite: stamp(2),
      OnsiteEstimatedCompletion: reached > 2 && est.etc != null ? t(-est.etc / 60) : null,
      Offsite: stamp(3),
      Complete: null,
      Team: taskingTeam(tm),
      Job: taskingJob(j),
      Sequence: sequence,
      Manifest: [],
      DistanceToScene: null,
      InjuriesSustained: false,
      AARCompleted: false,
      CISPRequired: false,
      RiskAssessmentCompleted: false,
      VesselUsed: false,
      PrimaryActivityType: null,
      PrimaryTaskType: null,
      ActionTaken: null,
      EquipmentUsed: [],
      EquipmentKeptByName: null,
      EquipmentKeptByNumber: null,
      Injuries: [],
      SafetyManagementSheet: null,
      JobTeamStatusTypeHistory: history,
    };
  };
  // ETA/ETC per team for its under-way job, covering each countdown state:
  // on track, due within 5 min, and overdue by more than 5 min (alert).
  const ESTIMATES = [{ etc: 35 }, { eta: -14 }, { etc: 4 }, { eta: 9 }];
  TEAM_SPECS.forEach(([, , , jobIdx], ti) => {
    jobIdx.forEach((ji, seq) => {
      // First job in a team's queue is under way; the rest are just tasked.
      const reached = seq === 0 ? (ti % 2 === 0 ? 3 : 2) : 1; // how many TASKING_STEPS are done
      const startH = Math.max(0.15, JOB_SPECS[ji][4] - 0.1);
      const stepTimes = TASKING_STEPS.slice(0, reached).map((_, k) => t(startH - k * 0.05));
      taskings.push(taskingRow(teams[ti], jobs[ji], seq + 1, reached, stepTimes, seq === 0 ? ESTIMATES[ti] : {}));
    });
  });
  benchTeams.forEach(([, , , jobIdx], k) => {
    const ti = TEAM_SPECS.length + k;
    jobIdx.forEach((ji, seq) => {
      const reached = seq === 0 ? (k % 2 === 0 ? 3 : 2) : 1;
      const startH = Math.max(0.15, specs[ji].spec[4] - 0.1);
      const stepTimes = TASKING_STEPS.slice(0, reached).map((_, n) => t(startH - n * 0.05));
      taskings.push(taskingRow(teams[ti], jobs[ji], seq + 1, reached, stepTimes, seq === 0 ? ESTIMATES[k % ESTIMATES.length] : {}));
    });
  });

  // What POST /Api/v1/Tasking creates (the mock calls this): a new "Tasked"
  // tasking at the end of the team's queue, so a "Task Team" click-through
  // shows the team on the incident after LAD refetches.
  const createTasking = (teamId, jobId) => {
    const tm = teams.find((x) => x.Id === Number(teamId));
    const j = jobs.find((x) => x.Id === Number(jobId));
    if (!tm || !j) return null;
    const seq = taskings.filter((x) => x.Team.Id === tm.Id).length + 1;
    const row = taskingRow(tm, j, seq, 1, [t(0)]);
    taskings.push(row);
    return row;
  };

  // PSN radio positions: a bare array of GeoJSON features (Beacon's
  // ResourceLocations/Radio), see BeaconClient/asset.js.
  const radio = TEAM_SPECS.filter((s) => s[4]).map(([, , , jobIdx, assetName, [dLat, dLng]], i) => {
    const anchor = jobIdx.length ? jobs[jobIdx[0]].Address : HQ;
    const lat = +(anchor.Latitude + dLat).toFixed(5);
    const lng = +(anchor.Longitude + dLng).toFixed(5);
    const seen = t(0.05);
    const id = 6100 + i;
    return {
      type: 'Feature',
      id,
      geometry: { type: 'Point', coordinates: [lng, lat] },
      properties: {
        type: 'Feature',
        id,
        name: assetName,
        capability: i % 2 ? null : 'Storm',
        entity: HQ.Name,
        resourceType: 'Vehicle',
        sourceType: 'SAP',
        licensePlate: `DM${String(10 + i * 7).padStart(2, '0')}XX`,
        serialNumber: `000DEMO${String(i).padStart(3, '0')}`,
        radioId: 9900000 + i,
        equipmentId: String(99000000 + i),
        lastSeen: seen,
        status: 'COMM',
        direction: null,
        talkgroup: i % 2 ? null : 'DEMO OPS 1',
        talkgroupLastUpdated: i % 2 ? null : seen,
        smartConnect: 'ACTIVE',
        radioLatitude: lat,
        radioLongitude: lng,
        radioLocationLastUpdated: seen,
        // DEM02 also carries a satellite tracker, so the satellite icon and
        // "Satellite:" line show in the asset popup and library.
        ...(assetName === 'DEM02' ? satellite({ n: 1, lat, lng, seen, cls: 'Class 3 RIB', status: 'ACTIVE', battery: 'Good' }) : satellite()),
      },
    };
  });

  // A satellite-only boat (no PSN radio) with an inactive tracker and a flat
  // battery. It matches no team, so it only shows on the Unmatched layer.
  {
    const lat = +(HQ.Latitude - 0.011).toFixed(5);
    const lng = +(HQ.Longitude + 0.009).toFixed(5);
    const seen = t(30);
    const id = 6190;
    radio.push({
      type: 'Feature',
      id,
      geometry: { type: 'Point', coordinates: [lng, lat] },
      properties: {
        type: 'Feature',
        id,
        name: 'DEMB1',
        capability: 'Flood Rescue',
        entity: HQ.Name,
        resourceType: 'Vessel',
        sourceType: 'SAP',
        licensePlate: null,
        serialNumber: null,
        radioId: null,
        equipmentId: null,
        lastSeen: seen,
        status: null,
        direction: null,
        talkgroup: null,
        talkgroupLastUpdated: null,
        smartConnect: null,
        radioLatitude: null,
        radioLongitude: null,
        radioLocationLastUpdated: null,
        ...satellite({ n: 2, lat, lng, seen, cls: 'Class 4 Punt', status: 'NON ACTIVE', battery: 'Replace' }),
      },
    });
  }

  // Extra radios (`assetCount`): the extra teams' own radios first (four in
  // five teams have one, near their first incident or the HQ), then
  // unmatched ones from other invented units, spread across the region.
  const fixtureRadio = radio.length;
  const benchRadio = [];
  {
    const rand = seeded(67890);
    const extraTeams = teams.slice(TEAM_SPECS.length).filter((_, k) => k % 5 !== 4);
    for (let k = 0; k < assetCount - fixtureRadio; k++) {
      const tm = extraTeams[k];
      const jobAt = tm && taskings.find((x) => x.Team.Id === tm.Id)?.Job.Address;
      const anchor = jobAt || HQ;
      const [lat, lng] = tm
        ? [anchor.Latitude + (rand() - 0.5) * 0.02, anchor.Longitude + (rand() - 0.5) * 0.02]
        : [HQ.Latitude + (rand() - 0.5) * 2.4, HQ.Longitude + (rand() - 0.5) * 3];
      const resourceType = k % 7 === 3 ? 'Vessel' : k % 11 === 5 ? 'Portable' : 'Vehicle';
      const capability = resourceType === 'Vessel' ? `Class ${1 + (k % 4)}` : BENCH_CAPABILITIES[k % BENCH_CAPABILITIES.length];
      // Most reported in the last two hours; one in 15 days ago.
      const seen = t(k % 15 === 14 ? 30 + (k % 48) : rand() * 2);
      const id = 7000 + k;
      const pos = { lat: +lat.toFixed(5), lng: +lng.toFixed(5) };
      const hasSat = k % 9 === 4;
      benchRadio.push({
        type: 'Feature',
        id,
        geometry: { type: 'Point', coordinates: [pos.lng, pos.lat] },
        properties: {
          type: 'Feature',
          id,
          name: tm ? tm.Callsign : `${BENCH_UNITS[k % BENCH_UNITS.length]}${String(10 + (k % 90))}${k >= 90 ? String.fromCharCode(65 + (Math.floor(k / 90) % 26)) : ''}`,
          capability,
          entity: tm ? HQ.Name : `Demo Unit ${1 + (k % 40)}`,
          resourceType,
          sourceType: 'SAP',
          licensePlate: resourceType === 'Vehicle' ? `DQ${String(k).padStart(4, '0')}` : null,
          serialNumber: `000BENCH${String(k).padStart(4, '0')}`,
          radioId: 9910000 + k,
          equipmentId: String(99200000 + k),
          lastSeen: seen,
          status: 'COMM',
          direction: null,
          talkgroup: k % 4 === 0 ? null : `DEMO OPS ${1 + (k % 6)}`,
          talkgroupLastUpdated: k % 4 === 0 ? null : seen,
          smartConnect: 'ACTIVE',
          radioLatitude: pos.lat,
          radioLongitude: pos.lng,
          radioLocationLastUpdated: seen,
          ...(hasSat
            ? satellite({ n: 100 + k, ...pos, seen, cls: resourceType === 'Vessel' ? capability : 'Class 3 RIB', status: 'ACTIVE', battery: 'Good' })
            : satellite()),
        },
      });
    }
    radio.push(...benchRadio);
  }

  // What GET ResourceLocations/Radio returns: the radios, with a share of the
  // extra ones (a different third each time) nudged along and reporting now,
  // like the live feed. The hand-written radios never move.
  let radioTick = 0;
  const startedAt = Date.now();
  const radioFeed = () => {
    radioTick += 1;
    const seen = beaconTime(new Date(now.getTime() + (Date.now() - startedAt)), 0);
    benchRadio.forEach((f, k) => {
      if ((k + radioTick) % 3) return;
      const p = f.properties;
      const lat = +(p.radioLatitude + 0.0004 * Math.sin(k + radioTick)).toFixed(5);
      const lng = +(p.radioLongitude + 0.0004 * Math.cos(k + radioTick)).toFixed(5);
      f.geometry.coordinates = [lng, lat];
      Object.assign(p, { radioLatitude: lat, radioLongitude: lng, lastSeen: seen, radioLocationLastUpdated: seen });
    });
    return radio;
  };

  // Vehicle telematics: a FeatureCollection (Beacon's
  // ResourceLocations/Telematics). displayName is "<callsign> <model>",
  // timestamp is epoch seconds.
  const telematics = {
    type: 'FeatureCollection',
    features: [
      ['DEM40', 'Isuzu D-Max', [-33.8061, 151.0122]],
      ['DEM41', 'Toyota HiLux', [-33.8243, 150.9874]],
    ].map(([cs, model, [lat, lng]], i) => ({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [lng, lat] },
      properties: {
        id: `f-00000000-0000-4000-8000-${String(i).padStart(12, '0')}`,
        type: 'vehicle',
        source: 'telematics',
        displayName: `${cs} ${model}`,
        timestamp: Math.floor(now.getTime() / 1000) - 120 * (i + 1),
        ignitionOn: i === 0,
        direction: 90 * i,
        speed: 0,
        eventTypeDescription: 'Health Check',
        prettyAddress: `${ADDRESSES[i + 2][0]} ${ADDRESSES[i + 2][1]}, ${ADDRESSES[i + 2][2]} NSW ${ADDRESSES[i + 2][3]}, Australia`,
        orgUnit: HQ.Code,
      },
    })),
  };

  // Aircraft: a FeatureCollection (Beacon's Aircraft). fixAt/lastEventAt
  // are epoch seconds; one helicopter is flying, the rest are parked, one
  // with a fix old enough to show greyed out and its rego only in its label.
  const nowSec = Math.floor(now.getTime() / 1000);
  const aircraft = {
    type: 'FeatureCollection',
    features: [
      ['Demo Bomber 901', 'Aircraft', 'VH-QZA', 'Air Tractor', 'AT-802', [-33.6010, 150.7790], 135, 4, 'EVT_LANDING', 40],
      ['Demo Spotter 902', 'Aircraft', 'VH-QZB', 'Cessna', '182', [-33.7300, 150.9600], 270, 2, 'EVT_TAKEOFF', 25],
      ['Demo Heli 903', 'Helicopter', 'VH-QZC', 'Bell', '412', [-33.8350, 151.0500], 60, 1, 'EVT_TAKEOFF', 15],
      ['Demo Heli 904 VH QZD', 'Helicopter', undefined, 'Airbus', 'AS350', [-33.9170, 150.9900], 0, 300, 'EVT_SHUTDOWN', 300],
    ].map(([label, assetType, registration, make, model, [lat, lng], track, fixMin, lastEvent, eventMin], i) => ({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [lng, lat] },
      properties: {
        id: `ac-00000000000000${String(i).padStart(2, '0')}`,
        type: 'aircraft',
        assetType,
        label,
        registration,
        make,
        model,
        altitude: fixMin > 30 ? 9 : [24, 610, 450, 9][i],
        speed: [0, 210, 160, 0][i],
        track,
        inNsw: true,
        fixAt: nowSec - fixMin * 60,
        receivedAt: nowSec - fixMin * 60 + 10,
        events: 'EVT_STANDARD',
        transport: 'cellular',
        distress: false,
        lastEvent,
        lastEventAt: nowSec - eventMin * 60,
        updatedAt: nowSec - fixMin * 60 + 60,
      },
    })),
  };

  const stampTag = (x) => ({ ...x, CreatedOn: '2015-01-01T00:00:00', CreatedBy: 1 });
  const tagGroups = {
    5: [TAGS.BranchDown, TAGS.TreeOnHouse].map(stampTag),
    6: [TAGS.RoofLeak].map(stampTag),
    ...Object.fromEntries(Object.entries(OPS_TAG_GROUPS).map(([groupId, tags]) => [groupId, tags.map(stampTag)])),
  };

  // What POST /Api/v1/OperationsLog creates (the mock calls this with the
  // form fields LAD sends), so a submitted log shows in the incident timeline.
  const allTags = Object.values(tagGroups).flat();
  const createOpsLogEntry = (form) => {
    const j = jobs.find((x) => x.Id === Number(form.get('JobId'))) || null;
    const tagIds = form.getAll('TagIds[]').map(Number);
    const tags = allTags.filter((tag) => tagIds.includes(tag.Id)).map(({ Id, Name, TagGroupId, Description }) => ({ Id, Name, TagGroupId, Description }));
    const row = opsLogRow(41000 + opsLog.length, j, form.get('Subject') || '', form.get('Text') || '', tags, t(0), form.get('ActionRequired') === 'true');
    opsLog.push(row);
    return row;
  };

  // Job history endpoint shape (Jobs/{id}/History).
  const jobHistory = (jobId) => {
    const j = jobs.find((x) => x.Id === jobId);
    if (!j) return [];
    return j.JobStatusTypeHistory.map((h) => ({
      Name: h.Name, Description: `Status changed to ${h.Name}`, TimeLogged: h.Timelogged, TimeStamp: h.CreatedOn, CreatedBy: h.CreatedBy,
    }));
  };

  // Team history shape (Teams/{id}/History), newest first: activation, the
  // members added, then each tasking's steps.
  const teamHistory = (teamId) => {
    const team = teams.find((x) => x.Id === teamId);
    if (!team) return [];
    const entry = (Name, at, Description = '') => ({ Name, Description, TimeLogged: at, TimeStamp: at, CreatedBy: OPERATOR });
    const from = Date.parse(team.TeamStatusStartDate);
    const after = (seconds) => new Date(from + seconds * 1000).toISOString();
    const members = team.Members.map((m) => {
      const name = `${m.Person.FirstName} ${m.Person.LastName}`;
      return entry(`${name} added to team${m.TeamLeader ? ' as team leader' : ''}`, after(3));
    });
    const steps = taskings.filter((x) => x.Team.Id === teamId).flatMap((x) =>
      x.JobTeamStatusTypeHistory.map((h) => entry(`${team.Callsign} ${h.Name} on incident ${x.Job.Identifier}`, h.TimeLogged)));
    return [
      entry('Team set as Activated', after(0), `${team.Callsign} set as Activated by ${OPERATOR.FullName}`),
      ...members,
      ...steps,
    ].sort((a, b) => Date.parse(b.TimeStamp) - Date.parse(a.TimeStamp));
  };

  // Image/IncidentThumbnails per job.
  const photos = new Map(Object.entries(PHOTO_COUNTS).map(([ji, n]) => [jobs[ji].Id, photoList(jobs[ji].Id, n)]));

  // Jobs/Search with ViewModelType=2 returns the same lean shape -- the only
  // search model carrying ImageCount.
  const leanJobs = jobs.map(taskingJob);

  return {
    hq: HQ, jobs, leanJobs, teams, taskings, radio, radioFeed, telematics, aircraft, tagGroups, jobHistory, teamHistory, opsLog, photos, icemsIncidents: ICEMS_INCIDENTS, timezone: TZ,
    powerOutages: powerOutages(now),
    councilSystems: councilSystems(now),
    createTasking, createOpsLogEntry,
  };
}

// Power outages, in the shape the power-outages Lambda returns
// (lambda/power-outages-v2): two unplanned and one planned near the HQ.
function powerOutages(now) {
  const iso = (hours) => new Date(now.getTime() + hours * 3600 * 1000).toISOString();
  const box = (lat, lng, d) => ({
    type: 'Polygon',
    coordinates: [[[lng - d, lat - d], [lng + d, lat - d], [lng + d, lat + d], [lng - d, lat + d], [lng - d, lat - d]]],
  });
  const outage = (provider, id, type, lat, lng, extra, area = null) => ({
    type: 'Feature',
    geometry: area || { type: 'Point', coordinates: [lng, lat] },
    properties: {
      provider, id, type, status: '', customers: null, cause: '', suburbs: '', streets: '',
      start: null, estRestore: null, updated: iso(-0.2), lat, lng, ...extra,
    },
  });
  const lat = HQ.Latitude;
  const lng = HQ.Longitude;
  const fetched = iso(-0.05);
  return {
    type: 'FeatureCollection',
    features: [
      outage('endeavour', 'SP 0000000101', 'unplanned', lat + 0.012, lng - 0.018, {
        status: 'Despatched', customers: 214, cause: 'Fallen tree on powerlines', suburbs: 'DEMOVILLE',
        start: iso(-1.5), estRestore: iso(2),
      }, box(lat + 0.012, lng - 0.018, 0.004)),
      outage('ausgrid', '900101', 'unplanned', lat - 0.016, lng + 0.021, {
        status: 'In progress', customers: 37, cause: 'Damaged equipment', suburbs: 'Sample Park',
        streets: 'Example St, Mock Rd', start: iso(-0.7), estRestore: iso(1.5),
      }),
      outage('endeavour', 'SP 0000000102', 'planned', lat + 0.022, lng + 0.011, {
        status: 'Prepared', customers: 96, cause: 'Maintenance Work', suburbs: 'TESTFORD',
        start: iso(18), estRestore: iso(24),
      }, box(lat + 0.022, lng + 0.011, 0.003)),
    ],
    meta: {
      generatedAt: fetched,
      providers: Object.fromEntries(
        [['ausgrid', 'Ausgrid', 1], ['endeavour', 'Endeavour Energy', 2], ['essential', 'Essential Energy', 0]].map(
          ([key, name, count]) => [key, { name, ok: true, fetchedAt: fetched, lastGoodAt: fetched, count }],
        ),
      ),
    },
  };
}

// Council systems, in the shape the council-systems Lambda returns
// (lambda/council-systems-v2), keyed by "council/dataset": two made-up
// flood warning areas and four catchments with rainfall totals near the HQ,
// and two more catchments for a second council.
function councilSystems(now) {
  const iso = (hours) => new Date(now.getTime() + hours * 3600 * 1000).toISOString();
  const lat = HQ.Latitude;
  const lng = HQ.Longitude;
  const meta = (dataset, council = 'parramatta', councilName = 'City of Parramatta') => ({
    council, councilName, system: 'FloodSmart', dataset,
    generatedAt: iso(-0.03), ok: true, lastGoodAt: iso(-0.03),
  });
  // Forecast for the next 5 hours as the Lambda returns it: the flood model
  // forecasts Minor for one area, the other is clear.
  const levels = (minor) => [{ level: 'minor', value: minor }, { level: 'moderate', value: minor + 0.8 }, { level: 'major', value: minor + 1.6 }];
  const window5 = { hours: 5, from: iso(0), to: iso(5) };
  const area = (name, description, pts, forecast) => ({
    type: 'Feature',
    geometry: { type: 'Polygon', coordinates: [[...pts, pts[0]].map(([dy, dx]) => [lng + dx, lat + dy])] },
    properties: { name, description, forecast },
  });
  // Totals scale with `wet` (mm since 9am); the others follow from it.
  const catchment = (name, pts, wet) => ({
    type: 'Feature',
    geometry: { type: 'Polygon', coordinates: [[...pts, pts[0]].map(([dy, dx]) => [lng + dx, lat + dy])] },
    properties: {
      name,
      anchor: null,
      totals: {
        since9am: wet, last1hr: wet * 0.2, last3hr: wet * 0.5, last6hr: wet * 0.8, last12hr: wet * 1.1,
        last24hr: wet * 1.4, last48hr: wet * 1.6, max6hr: wet * 0.9, next3hr: wet * 0.3, next6hr: wet * 0.6,
        next12hr: wet * 1.2, next24hr: wet * 2, next48hr: wet * 2.6, next72hr: wet * 3,
      },
    },
  });
  // Impact assets as the Lambda returns them: the council's 12-hour run status
  const impact = (name, type, status, dy, dx) => ({
    type: 'Feature',
    geometry: { type: 'Point', coordinates: [lng + dx, lat + dy] },
    properties: {
      name, type, area: 'North', status,
      forecastFrom: status === 'unknown' ? null : iso(-1),
      forecastUntil: status === 'unknown' ? null : iso(13),
    },
  });
  return {
    'parramatta/warning-areas': {
      type: 'FeatureCollection',
      features: [
        area('Sample Creek', 'Properties near Sample Creek in Demoville and Testford.',
          [[0.006, -0.030], [0.016, -0.012], [0.010, 0.004], [-0.002, -0.006], [-0.004, -0.024]],
          { status: 'minor', thresholds: levels(12.4), ...window5, value: 12.71, peakAt: iso(3.5), thresholdValue: 12.4, expectedAt: iso(2.2) }),
        area('Example River CBD', 'Properties near Example River in Demo City.',
          [[-0.004, 0.002], [0.004, 0.018], [-0.006, 0.032], [-0.014, 0.020], [-0.012, 0.004]],
          { status: 'clear', thresholds: [{ level: 'pim', value: 2.5 }, ...levels(3.5)], ...window5, value: 1.21, peakAt: iso(1) }),
      ],
      meta: meta('warning-areas'),
    },
    'parramatta/flood-impacts': {
      type: 'FeatureCollection',
      features: [
        impact('Sample Creek Bridge', 'Road or crossing', 'flooded', 0.008, -0.018),
        impact('Example Rd crossing', 'Road or crossing', 'not_flooded', -0.006, 0.012),
        impact('Demo Hospital, Mock St', 'Healthcare', 'not_flooded', 0.004, 0.006),
        impact('Testford Pde Levee U/S', 'Levee', 'unknown', 0.013, -0.006),
        impact('Sample Cres homes', 'Houses', 'flooded', 0.010, -0.014),
        impact('Old Demo Mill', 'Historical landmark', 'not_flooded', -0.002, -0.004),
      ],
      meta: meta('flood-impacts'),
    },
    'parramatta/flood-hazard': {
      type: 'FeatureCollection',
      features: [{
        type: 'Feature',
        geometry: null,
        properties: {
          runs: [
            { area: 'North', available: true, forecastFrom: iso(-3), forecastUntil: iso(35), runUpdatedAt: iso(-0.6) },
            { area: 'South', available: false, forecastFrom: iso(-42), forecastUntil: iso(-2), runUpdatedAt: iso(-40) },
          ],
          minDepth: 0.02,
          cellMetres: 25,
          method: 'AIDR Guideline 7-3, Table 2',
          grid: hazardGrid(lat, lng),
        },
      }],
      meta: meta('flood-hazard'),
    },
    'parramatta/catchment-rainfall': {
      type: 'FeatureCollection',
      features: [
        catchment('Sample Creek', [[0.020, -0.040], [0.020, -0.010], [0.002, -0.010], [0.002, -0.040]], 3),
        catchment('Testford Creek', [[0.020, -0.010], [0.020, 0.015], [0.002, 0.015], [0.002, -0.010]], 9),
        catchment('Example River', [[0.002, -0.010], [0.002, 0.035], [-0.016, 0.035], [-0.016, -0.010]], 22),
        catchment('Mock Creek', [[0.002, -0.040], [0.002, -0.010], [-0.030, -0.010], [-0.030, -0.040]], 48),
      ],
      meta: meta('catchment-rainfall'),
    },
    ...councilCameras(lat, lng, iso),
    'northernbeaches/catchment-rainfall': {
      type: 'FeatureCollection',
      features: [
        catchment('Sample Lagoon', [[0.020, 0.035], [0.020, 0.060], [0.002, 0.060], [0.002, 0.035]], 15),
        catchment('Example Beach', [[0.002, 0.035], [0.002, 0.060], [-0.016, 0.060], [-0.016, 0.035]], 64),
      ],
      meta: { ...meta('catchment-rainfall', 'northernbeaches', 'Northern Beaches Council'), system: 'FLASH' },
    },
  };
}

// Made-up council flood cameras as the Lambda returns them
// (lambda/council-systems-v2/tweed.mjs): the list, then each camera's latest
// image. One camera's last image is old (not updating) and its position
// approximate; one has no time (it's only stamped on the image); one has no
// latest image (the camera site is down), so its popup shows the error; the
// last two are cut from a live video (clarence.mjs), one sent inline as a data
// URL, the other off (blank in the video). All but Mockford Ford have a view
// (bearing and width) for the map's cone.
function councilCameras(lat, lng, iso) {
  const meta = (item) => ({
    council: 'tweed', councilName: 'Tweed Shire Council', system: 'Flood monitoring cameras', dataset: 'flood-cameras',
    ...(item ? { item } : {}), generatedAt: iso(-0.03), ok: true, lastGoodAt: iso(-0.03),
  });
  const cams = [
    ['samplecreekbridge', 'Sample Creek Bridge', 0.009, -0.022, -0.1],
    ['exampleroad', 'Example Road causeway', -0.008, 0.016, -2.3],
    ['mockfordford', 'Mockford Ford', -0.004, -0.032, 'unstamped'],
    ['testfordweir', 'Testford Weir', 0.003, 0.03, null],
    ['samplelanebridge', 'Samplelane Bridge', 0.014, 0.008, -0.01, 'inline'],
    ['mockvillecrossing', 'Mockville Crossing', -0.013, -0.01, -0.01, 'offline'],
  ];
  const VIEWS = { samplecreekbridge: [32, 60], exampleroad: [200, 75], testfordweir: [110, 45], samplelanebridge: [300, 60], mockvillecrossing: [150, 90] };
  const timelapseUrl = (id) => `https://floodcam.example.test/CameraImages.aspx?folder=${id}&viewmode=timelapse`;
  const point = ([id, name, dy, dx], properties) => ({
    type: 'Feature',
    geometry: { type: 'Point', coordinates: [lng + dx, lat + dy] },
    properties: {
      id, name, timelapseUrl: timelapseUrl(id),
      ...(id === 'exampleroad' ? { approximate: true } : {}),
      ...(VIEWS[id] ? { bearing: VIEWS[id][0], fov: VIEWS[id][1] } : {}),
      ...(id === 'samplelanebridge' ? { liveUrl: 'http://video.example.test/LiveApp/play.html?name=demogrid' } : {}),
      ...properties,
    },
  });
  const latest = (c, i) => {
    if (c[5] === 'inline') return { imageUrl: `demo-camera-inline:${i}`, takenAt: iso(c[4]) }; // mockBeacon.mjs makes it a data URL
    if (c[5] === 'offline') return { imageUrl: null, takenAt: iso(c[4]), offline: true };
    return { imageUrl: `https://lambda.lighthouse-extension.com/demo-camera/${i}.jpg`, takenAt: c[4] === 'unstamped' ? null : iso(c[4]) };
  };
  const out = {
    'tweed/flood-cameras': {
      type: 'FeatureCollection',
      features: cams.map((c, i) => point(c, {
        gaugeUrl: i === 0 ? 'https://gauges.example.test/sample-creek' : null,
        latestPath: `tweed/flood-cameras/${c[0]}`,
      })),
      meta: meta(),
    },
  };
  cams.forEach((c, i) => {
    if (c[4] == null) return; // 404: the popup's error
    out[`tweed/flood-cameras/${c[0]}`] = {
      type: 'FeatureCollection',
      features: [point(c, latest(c, i))],
      meta: meta(c[0]),
    };
  });
  return out;
}

// A made-up forecast flood hazard grid (lambda/council-systems-v2/hazard.mjs
// encoding): a winding river band south of the HQ, deep and fast in the
// middle (H6) shading out to H1 at the edges, with matching depths/velocities.
function hazardGrid(lat, lng) {
  const width = 120;
  const height = 80;
  const cellLon = 25 / (111320 * Math.cos((lat * Math.PI) / 180));
  const cellLat = 25 / 110574;
  const west = lng - (width / 2) * cellLon;
  const north = lat + (height / 4) * cellLat;
  const hazard = new Uint8Array(width * height);
  const depth = new Uint16Array(width * height);
  const velocity = new Uint16Array(width * height);
  const bands = [[4.5, 150], [3.0, 120], [1.8, 50], [1.0, 40], [0.45, 30], [0.2, 20]]; // [depth m, velocity cm/s] by distance
  for (let r = 0; r < height; r++) {
    for (let c = 0; c < width; c++) {
      const centre = 45 + 8 * Math.sin(c / 14);
      const dist = Math.floor(Math.abs(r - centre) / 2);
      if (dist >= bands.length) continue;
      const i = r * width + c;
      hazard[i] = 6 - dist;
      depth[i] = Math.round(bands[dist][0] * 100);
      velocity[i] = bands[dist][1];
    }
  }
  const b64 = (t) => Buffer.from(t.buffer).toString('base64');
  return { west, north, cellLon, cellLat, width, height, hazard: b64(hazard), depth: b64(depth), velocity: b64(velocity) };
}
