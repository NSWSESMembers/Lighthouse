/* eslint-disable @typescript-eslint/no-this-alias */
import ko from 'knockout';
import moment from 'moment';
import { eventPicker } from '../../shared/eventPicker.js';
import { hqPicker } from '../../shared/hqPicker.js';
import { documentHtml, fileName, nextReportText, periodText, whenText, written } from '../lib/document.js';
import { markNew, uncoloured } from '../lib/changes.js';
import { CONSIDER } from '../lib/consider.js';
import { buildDocx } from '../lib/docx.js';
import { buildPdf } from '../lib/pdf.js';
import { readRecord, recordText } from '../lib/sitrepRecord.js';
import { createSitrepStore } from '../lib/sitrepStore.js';
import { beaconOpsLog } from '../lib/opsLogEntries.js';
import { CheckoutLostError, createAwsIndex } from '../lib/awsIndex.js';
import { eventNumberProblem, shownEventNumber } from '../lib/eventNumber.js';
import { memberNames } from '../lib/memberNames.js';
import { decodeJwtSub } from '../../tasking/utils/jwt.js';
import { findUnits, groupClusters, searchClusters } from '../lib/clusters.js';
import { hqSelect } from '../lib/hqSelect.js';
import { homeVM } from './homeVM.js';
import { CHARTS, breakdown, loadFacts } from '../lib/statistics.js';
import { drawChart } from '../lib/chartImage.js';
import { fetchActiveTeams, resourceLines, withResourceLines } from '../lib/resources.js';
import { countFieldMembers, fetchMemberActivity } from '../lib/memberActivity.js';
import { BOM_HEADING, HAZARDS_HEADING, hazardHtml } from '../lib/warnings.js';
import { GAUGE_KEYS, RIVER_STATES, riversIncomplete, timeText, writtenRivers } from '../lib/rivers.js';
import { linkedWarnings, syncLinks, warningsDialog } from './warningsDialog.js';
import { bomSource, hazardSource } from '../../../shared/warnings/sources.js';

export const EVENT_NAMES = ['Severe Weather Event'];

/**
 * The report's sections and their rich text fields: [title, hint]. A title
 * ending in * has to be filled; the rest have an Include tick. A section marked
 * together has its fields in one box on the page; untitled, their names are
 * left off the document.
 */
// How long the alert about fetched figures stays up.
const NOTICE_MS = 6000;

export const SECTIONS = [
  ['Situation', [
    ['Current Situation*', 'What has happened so far and where'],
    ['Current Warnings', 'Current Severe Weather and Flood warnings'], // with its own warnings boxes
  ]],
  ['Impact', [
    ['Statistics*'], // charts, not text: see lib/statistics.js
    ['Key Points', 'The main points about the impact'],
    ['Significant Incidents', 'Incidents worth calling out, and where they are up to'],
  ]],
  ['Resources', [
    ['SES Resources*', 'Teams and members committed and available'],
    ['Supporting Agency resource info / other misc resourcing info', 'Who is assisting and what they are doing'],
  ], { together: true, untitled: true }],
  ['Execution', [['Execution*', 'What is being done in this operational period']]],
  ['Emerging Issues', [['Emerging Issues*', 'Problems that are developing or expected']]],
  ['Prognosis', [
    ['Weather Forecast', 'BoM forecast for the next operational period'],
    ['Prognosis*', 'How the operation is expected to develop'],
  ]],
  ['Safety', [['Safety Points*', 'Hazards and safety messages']]],
];

/** The fields a SITREP can't do without, as the page labels them. */
const REQUIRED = {
  eventName: 'Event Name',
  location: 'Event HQ',
  sitrepNumber: 'SITREP Number',
  date: 'SITREP Date',
  time: 'SITREP Time',
  statsFrom: 'Reporting Period From',
  statsTo: 'Reporting Period To',
};

/**
 * The SITREP Generator page (pages/sitrepgenerator.html), a Community Project
 * opened from Beacon's Lighthouse menu: the headquarters' events, then for one
 * SITREP its event and SITREP details and the report's sections.
 *
 * @param {object} [deps]
 * @param {string|null} [deps.hqName]  the HQ selected in Beacon
 * @param {string} [deps.guideUrl]  the user guide for this build
 * @param {{host: string, userId: string, hqIds?: string[]}} [deps.params]
 * @param {object} [deps.client]  BeaconClient (events.search; entities.search, .children and .get; job.search; team.search)
 * @param {object} [deps.store]  where SITREPs are kept (lib/sitrepStore.js)
 * @param {() => Promise<object>} [deps.clusters]  unitClusters.json
 * @param {number} [deps.minBusyMs=0]  the least the saving animation is shown
 * @param {(title: string, data: object) => string} [deps.drawChart]  a pie as an image URL
 * @param {(message: object) => Promise<object>} [deps.sendMessage]  to the background script
 * @param {(url: string) => Promise<boolean>} [deps.requestPermission]  called from a click
 * @param {typeof fetch} [deps.fetchImpl]
 * @param {Date} [deps.now]
 * @param {(name: string, content: Uint8Array, extension: string) => void} [deps.download]
 * @param {() => Promise<ArrayBuffer>} [deps.loadShell]  the Word template shell
 * @param {() => Promise<{logo: string, fonts: object}>} [deps.loadPdfAssets]
 * @param {(question: string) => boolean} [deps.confirm]
 * @param {() => void} [deps.print]
 */
export function SitrepGeneratorPageVM(deps = {}) {
  const self = this;
  const LOCAL = 'YYYY-MM-DDTHH:mm'; // as datetime-local inputs have it
  const draw = deps.drawChart || drawChart;

  self.pageTitle = 'Lighthouse - SITREP Generator';
  self.guideUrl = deps.guideUrl || 'https://lighthouse.ses.nsw.gov.au/guides/sitrep/';
  self.eventNames = EVENT_NAMES;

  const freshDetails = () => {
    const at = moment(deps.now || new Date());
    return {
      eventName: '',
      location: '', // the event HQ's name
      eventNumber: '',
      sitrepNumber: '1',
      date: at.format('YYYY-MM-DD'),
      time: at.format('HH:mm'),
      preparedRole: '',
      preparedName: '',
      icName: '',
      // The report's closing line: when the next one is due, or that none is.
      nextDate: at.format('YYYY-MM-DD'),
      nextTime: '',
      noFurther: false,
      // The reporting period: what the statistics count.
      statsFrom: at.clone().subtract(24, 'hours').format(LOCAL),
      statsTo: at.format(LOCAL),
    };
  };
  self.details = Object.fromEntries(Object.entries(freshDetails()).map(([key, value]) => [key, ko.observable(value)]));

  /* ---- which screen: 'home', 'issues', 'editor' or 'view' (read only) -- */
  self.view = ko.observable('home');
  self.onHome = ko.pureComputed(() => self.view() === 'home');
  self.onIssues = ko.observable(false);
  self.onEditor = ko.pureComputed(() => self.view() === 'editor');
  self.onView = ko.pureComputed(() => self.view() === 'view');
  self.view.subscribe((view) => self.onIssues(view === 'issues'));

  /* The event being worked on, once it has been created. */
  self.eventId = ko.observable(null);
  self.created = ko.pureComputed(() => !!self.eventId());

  self.token = ko.observable(null);
  /* Who is signed in: the only thing about them that leaves Beacon. */
  const memberId = () => String((self.token() && decodeJwtSub(self.token())) || '');
  const ctx = () => ({ host: deps.params.host, userId: deps.params.userId, token: self.token() });

  // The Event Number box searches Beacon; choosing an event names it too.
  self.events = eventPicker({
    search: async (query) => (await deps.client.events.search(query, ctx())).results,
    recent: async () => (await deps.client.events.recent(ctx())).results,
    value: self.details.eventNumber,
    choose: ({ number, name }) => {
      if (number) self.details.eventNumber(number);
      if (name) self.details.eventName(name);
    },
  });

  /* ---- headquarters: the event's, and those the report covers ---------- */

  const clusters = ko.observableArray([]);
  self.loadClusters = async () => {
    try {
      clusters(groupClusters(await deps.clusters?.()));
    } catch (error) {
      console.error('SITREP Generator: couldn’t load the clusters', error);
    }
  };
  self.loadClusters();
  const members = memberNames(async (id) => (await deps.client.users.search(id, ctx())).results);
  const store =
    deps.store ||
    createSitrepStore({
      index: createAwsIndex({ token: () => self.token() }),
      opsLog: beaconOpsLog(() => deps.client.operationslog, ctx),
    });
  const searchHqs = async (query) => (await deps.client.entities.search(encodeURIComponent(query), ctx())).results;

  /** Add a cluster's units to the included headquarters. */
  async function includeCluster(id, stillWanted = () => true) {
    const cluster = clusters().find((c) => c.id === id);
    if (!cluster) return;
    try {
      const { entities, missing } = await findUnits(cluster.units, searchHqs);
      if (!stillWanted()) return;
      entities.forEach(self.hqs.add);
      if (missing.length) self.hqs.error(`Couldn’t find these units in Beacon: ${missing.join(', ')}.`);
    } catch (error) {
      console.error('SITREP Generator: couldn’t add the cluster’s units', error);
      self.hqs.error(`Couldn’t add the units of ${cluster.name}.`);
    }
  }

  self.hqs = hqPicker({
    search: searchHqs,
    children: (id) => deps.client.entities.children(id, ctx()),
    extra: (query) =>
      searchClusters(clusters(), query).map((c) => ({
        name: `${c.name} (cluster)`,
        choose: () => includeCluster(c.id),
      })),
  });

  self.eventHq = hqSelect({ search: searchHqs, clusters, choose: (hq) => self.chooseEventHq(hq) });
  const addingUnits = ko.observable(0); // cluster searches not yet answered
  /** A new event's HQ starts off its included headquarters. */
  self.chooseEventHq = async (hq) => {
    if (self.created()) return;
    self.eventHq.value(hq);
    self.details.location(hq.name);
    self.hqs.clear();
    self.hqs.error('');
    if (hq.type !== 'cluster') self.hqs.add({ Id: hq.id, Name: hq.name, EntityTypeId: hq.type === 'zone' ? 2 : 1 });
    else {
      addingUnits(addingUnits() + 1);
      try {
        await includeCluster(hq.id, () => self.eventHq.value() === hq);
      } finally {
        addingUnits(addingUnits() - 1);
      }
    }
  };

  const homeHq = hqSelect({ search: searchHqs, clusters });

  // The first screen starts on the HQ in focus in Beacon.
  const focusId = deps.params?.hqIds?.[0];
  let asked = false;
  self.setToken = async (token) => {
    self.token(token);
    if (asked || !focusId || !token) return;
    asked = true;
    let entity = null;
    try {
      entity = await deps.client.entities.get(focusId, ctx());
    } catch (error) {
      console.error('SITREP Generator: couldn’t look up the selected HQ', error);
    }
    const name = deps.hqName || entity?.Name;
    if (!name || homeHq.value()) return; // one has been chosen since
    homeHq.value({ type: entity?.EntityTypeId === 2 ? 'zone' : 'unit', id: String(focusId), name });
  };

  const needed = (label) => `You need to fill in '${label}'.`;

  /* ---- statistics: the ticked pies, for the included headquarters ------ */

  const TICKED = ['status', 'type'];
  self.charts = CHARTS.map((chart) => ({ ...chart, ticked: ko.observable(TICKED.includes(chart.key)) }));
  const anyTicked = ko.pureComputed(() => self.charts.some((c) => c.ticked()));
  const query = ko.pureComputed(() => {
    const start = moment(self.details.statsFrom(), LOCAL, true);
    const end = moment(self.details.statsTo(), LOCAL, true);
    const hqIds = self.hqs.selected().map((hq) => hq.id);
    if (!hqIds.length || !start.isValid() || !end.isValid() || !start.isBefore(end)) return null;
    return { hqIds, start: start.toDate(), end: end.toDate(), key: [start.format(LOCAL), end.format(LOCAL), ...hqIds].join() };
  });
  const loadedStats = ko.observable(null); // {key, facts}
  const statsFailed = ko.observable(''); // why, when the last load failed
  self.statsLoading = ko.observable(false);
  let wanted = '';
  const opening = ko.observable(false); // a data file is being put on the page

  async function loadStatistics(q) {
    wanted = q.key;
    statsFailed('');
    self.statsLoading(true);
    try {
      const facts = await loadFacts(deps.client, q, ctx());
      if (wanted !== q.key) return; // the period or HQs have changed since
      loadedStats({ key: q.key, facts });
    } catch (error) {
      if (wanted !== q.key) return;
      console.error('SITREP Generator: couldn’t load the statistics', error);
      // Beacon's status, or what stopped the request; the full address stays in the console.
      statsFailed(error.status ? `${error.status} ${error.statusText || ''}`.trim() : String(error.message || error));
    }
    self.statsLoading(false);
  }

  const current = () => (loadedStats() && loadedStats().key === query()?.key ? loadedStats() : null);
  self.statImages = ko.pureComputed(() => {
    const stats = current();
    if (!stats) return [];
    return self.charts
      .filter((c) => c.ticked())
      .map((c) => ({ title: c.title, src: draw(c.title, breakdown(stats.facts, c)) }));
  });
  self.statsProblem = ko.pureComputed(() => {
    if (!anyTicked()) return 'You need to tick at least one chart.';
    if (!query()) return 'Set the reporting period in Event details.';
    if (statsFailed()) return `Couldn’t load the statistics from Beacon (${statsFailed()}). Press Refresh to try again.`;
    return current() ? '' : 'The statistics haven’t loaded yet.';
  });
  self.refreshStatistics = () => {
    const q = query();
    if (q && deps.client && self.token()) loadStatistics(q);
  };
  // Fetch as soon as there is a chart to draw, and again when what it counts changes.
  ko.computed(() => {
    // Half a file's dates and headquarters are no period to ask Beacon about.
    if (opening()) return;
    const q = query();
    if (!anyTicked() || !q || !self.token() || q.key === wanted) return;
    ko.ignoreDependencies(() => loadStatistics(q));
  });
  self.problem = Object.fromEntries(
    Object.entries(REQUIRED).map(([key, label]) => [
      key,
      ko.pureComputed(() => (String(self.details[key]() || '').trim() ? '' : needed(label))),
    ]),
  );
  // Optional, but only in the one form.
  self.problem.eventNumber = ko.pureComputed(() => eventNumberProblem(self.details.eventNumber()));
  const periodEnds = ['statsFrom', 'statsTo'].map((key) => self.problem[key]);
  self.periodOrder = ko.pureComputed(() => {
    if (periodEnds.some((problem) => problem())) return '';
    return self.details.statsFrom() < self.details.statsTo() ? '' : 'The From time must be before the To time.';
  });
  self.periodText = ko.pureComputed(() =>
    periodText({ statsFrom: self.details.statsFrom(), statsTo: self.details.statsTo() }),
  );
  self.hqProblem = ko.pureComputed(() => (self.hqs.count() ? '' : 'You need to add at least one headquarters.'));

  const toFill = ko.pureComputed(
    () => [...Object.values(self.problem), self.periodOrder, self.hqProblem].filter((problem) => problem()).length,
  );
  self.status = ko.pureComputed(() => (toFill() ? `${toFill()} to fill` : 'Done'));

  /* ---- navigation: 0 is Event details, then one step per section ------- */

  self.step = ko.observable(0);
  // The sections open once the event is created and Event details filled.
  const locked = () => !self.created() || toFill() > 0;
  self.go = (step) => {
    if (step >= 0 && step <= SECTIONS.length && (!step || !locked())) self.step(step);
  };
  /* ---- the previous issue, when this one was started from its file ----- */

  self.previous = ko.observable(null);
  self.fresh = ko.observableArray([]); // lines generated for this issue
  self.autoNumbered = ko.pureComputed(() => {
    const was = Number(self.previous()?.details.sitrepNumber);
    return was && Number(self.details.sitrepNumber()) === was + 1 ? `Auto incremented from ${was}.` : '';
  });

  self.fromCarried = ko.pureComputed(() => {
    const end = self.previous()?.details.statsTo;
    return end && self.details.statsFrom() === end ? 'Automatically set to the end of the previous SITREP’s reporting period' : '';
  });

  // What the previous issue said in a field. What it left out, it never said.
  const sent = (prior, title) => (prior.include[title] === false ? '' : prior.fields[title] || '');
  const ownBefore = (section, b) =>
    self.previous()?.added.find((a) => a.section === section && a.title === b.heading() && a.include);
  /** What a box's text is compared with to tell what's new, or null. */
  const since = (before, fresh = []) => {
    const prior = self.previous();
    return prior && { before: before(prior) || '', fresh };
  };
  self.bomSince = ko.pureComputed(() =>
    since((prior) => (prior.include['Current Warnings'] === false ? '' : prior.fields[BOM_HEADING])),
  );

  /* ---- resources: the activated teams' totals -------------------------- */

  self.resourcesLoading = ko.observable(false);
  self.resourcesError = ko.observable('');
  self.resourcesNote = ko.observable('');
  // The reporting period's unique members, or null (saying why) if it can't be had.
  async function membersInPeriod() {
    const q = query();
    if (!q) {
      self.resourcesNote('Set the reporting period to count the members active during it.');
      return null;
    }
    try {
      const csv = await fetchMemberActivity(deps.fetch || fetch.bind(globalThis), { ...q, source: deps.params.source });
      return countFieldMembers(csv, self.hqs.selected().map((hq) => hq.name));
    } catch (error) {
      console.error('SITREP Generator: couldn’t count the members in the period', error);
      self.resourcesError('Couldn’t get the period’s members from the Member Activity report. Check you’re signed in to Beacon.');
      return null;
    }
  }

  // What the fetched figures cover, said each time they're fetched.
  self.fetchNotice = ko.observable(false);
  let noticeTimer = null;
  self.closeFetchNotice = () => {
    clearTimeout(noticeTimer);
    self.fetchNotice(false);
  };
  self.fetchResources = async () => {
    const hqIds = self.hqs.selected().map((hq) => hq.id);
    if (self.resourcesLoading() || !hqIds.length) return;
    self.fetchNotice(true);
    clearTimeout(noticeTimer);
    noticeTimer = setTimeout(self.closeFetchNotice, NOTICE_MS);
    self.resourcesLoading(true);
    self.resourcesError('');
    self.resourcesNote('');
    try {
      const [teams, inPeriod] = await Promise.all([
        fetchActiveTeams(deps.client, { hqIds, now: new Date() }, ctx()),
        membersInPeriod(),
      ]);
      const field = self.sections.flatMap((s) => s.blocks).find((b) => b.isResources);
      const lines = resourceLines(teams, inPeriod);
      // On a follow-on issue, fetched totals are new whether or not they moved.
      self.fresh(self.previous() ? lines : []);
      field.html(withResourceLines(field.html(), lines));
      if (!lines.length && !self.resourcesNote()) self.resourcesNote('No active field teams found.');
    } catch (error) {
      console.error('SITREP Generator: couldn’t get the teams', error);
      self.resourcesError('Couldn’t get the teams from Beacon.');
    }
    self.resourcesLoading(false);
  };

  /* ---- warnings: the Bureau's links and the HazardsNearMe table ------- */

  self.bom = ko.observable('');
  self.hazards = ko.observableArray([]);
  self.hazardTable = ko.pureComputed(() => (self.hazards().length ? hazardHtml(self.hazards()) : ''));
  self.hasHazards = ko.pureComputed(() => self.hazards().length > 0);
  self.removeHazards = () => self.hazards([]);
  self.dialog = ko.observable(null); // the Fetch window that's open
  const closeDialog = () => self.dialog(null);
  self.fetchBom = () =>
    self.dialog(
      warningsDialog({
        feed: bomSource(BOM_HEADING, deps),
        chosen: linkedWarnings(self.bom()),
        insert: (warnings) => self.bom(syncLinks(self.bom(), warnings)),
        close: closeDialog,
      }),
    );
  self.fetchHazards = () =>
    self.dialog(
      warningsDialog({
        feed: hazardSource(HAZARDS_HEADING, deps),
        chosen: self.hazards().map((w) => w.url),
        insert: (warnings) =>
          self.hazards(warnings.map(({ title, level, action, url }) => ({ title, level, action, url }))),
        close: closeDialog,
      }),
    );

  /* ---- river levels: each river system's gauges, filled by hand -------- */

  self.riverStates = RIVER_STATES;
  self.rivers = ko.observableArray([]);
  function gaugeModel(river, values = {}) {
    const gauge = Object.fromEntries(GAUGE_KEYS.map((key) => [key, ko.observable(values[key] || '')]));
    gauge.blank = Object.fromEntries(GAUGE_KEYS.map((key) => [key, ko.pureComputed(() => !gauge[key]().trim())]));
    gauge.timeShown = ko.pureComputed(() => timeText(gauge.time()));
    // A river system keeps at least one.
    gauge.remove = () => river.gauges().length > 1 && river.gauges.remove(gauge);
    return gauge;
  }
  function riverModel({ name = '', gauges = [] } = {}) {
    const river = { name: ko.observable(name), gauges: ko.observableArray([]) };
    river.gauges((gauges.length ? gauges : [{}]).map((g) => gaugeModel(river, g)));
    river.noName = ko.pureComputed(() => !river.name().trim());
    river.onlyGauge = ko.pureComputed(() => river.gauges().length < 2);
    river.addGauge = () => river.gauges.push(gaugeModel(river));
    river.remove = () => self.rivers.remove(river);
    return river;
  }
  self.addRiver = () => self.rivers.push(riverModel());
  // The browser's own picker: a click anywhere on the field opens it.
  self.pickTime = (gauge, event) => {
    try {
      event.target.showPicker?.();
    } catch {
      // Not allowed or not supported: the field can still be typed into.
    }
    return true;
  };
  const riverData = () =>
    self.rivers().map((r) => ({
      name: r.name(),
      gauges: r.gauges().map((g) => Object.fromEntries(GAUGE_KEYS.map((key) => [key, g[key]()]))),
    }));

  /**
   * One field. Fixed ones are known by their title; ones the user adds have a
   * heading of their own to type and can be removed.
   */
  function blockModel({ title = '', hint = '', required = false, custom = false }) {
    const isStats = title === 'Statistics';
    const isWarnings = title === 'Current Warnings';
    const html = ko.observable('');
    const block = {
      title,
      hint,
      consider: CONSIDER[title] || [],
      required,
      custom,
      optional: !required,
      isStats,
      isWarnings,
      isText: !isStats && !isWarnings,
      isResources: title === 'SES Resources',
      // The mandatory lists; the two narratives are written as prose.
      bullet: required && title !== 'Current Situation' && title !== 'Prognosis',
      label: title || 'Block text',
      heading: ko.observable(''),
      focus: ko.observable(false),
      html,
      include: ko.observable(required),
      location: self.details.location,
    };
    // SES Resources' own button, in its editor's toolbar.
    block.action = block.isResources
      ? { id: 'sr-fetch-resources', text: 'Fetch Field Team Data', run: () => self.fetchResources(), busy: self.resourcesLoading }
      : null;
    block.problem = isStats
      ? self.statsProblem
      : ko.pureComputed(() => {
          if (required && !written(html())) return needed(title);
          // Only what will print has to be complete.
          if (isWarnings && block.include() && riversIncomplete(riverData())) {
            return 'Each river system needs a name, and each gauge a location, time, level and state.';
          }
          return '';
        });
    block.off = ko.pureComputed(() => !block.include());
    // Writing in a field ticks Include; emptying it again unticks it.
    if (!required) {
      const filled = () => written(html()) || (isWarnings && (written(self.bom()) || self.hazards().length > 0 || self.rivers().length > 0));
      ko.pureComputed(filled).subscribe(block.include);
    }
    block.group = { fields: [block] };
    return block;
  }

  self.sections = SECTIONS.map(([name, fields, { together = false, untitled = false } = {}]) => {
    const marked = (block) => {
      block.since = ko.pureComputed(() =>
        since(
          (prior) => (block.custom ? ownBefore(name, block)?.html : sent(prior, block.title)),
          block.isResources ? self.fresh() : [],
        ),
      );
      block.headingNew = ko.pureComputed(() => !!self.previous() && block.custom && !ownBefore(name, block));
      return block;
    };
    const blocks = fields.map(([heading, hint]) => {
      const title = heading.replace(/\*$/, '');
      return marked(blockModel({ title, hint, required: title !== heading }));
    });
    const added = ko.observableArray([]);
    const newBlock = () => {
      const block = marked(blockModel({ custom: true }));
      block.remove = () => added.remove(block);
      added.push(block);
      return block;
    };
    // Each group is one box on the page.
    const fixed = together ? [{ fields: blocks }] : blocks.map((b) => b.group);
    return {
      name,
      untitled,
      blocks,
      added,
      newBlock,
      addBlock: () => newBlock().focus(true),
      groups: ko.pureComputed(() => [...fixed, ...added().map((b) => b.group)]),
    };
  });

  const stepModel = (index, name, status) => ({
    number: index + 1,
    name,
    status,
    current: ko.pureComputed(() => self.step() === index),
    done: ko.pureComputed(() => self.step() > index),
    disabled: ko.pureComputed(() => index > 0 && locked()),
    select: () => self.go(index),
  });
  self.startStep = stepModel(0, 'Event details', self.status);
  self.steps = self.sections.map(({ name, blocks }, i) =>
    stepModel(
      i + 1,
      name,
      ko.pureComputed(() => {
        if (!blocks.some((b) => b.required)) return '';
        const left = blocks.filter((b) => b.problem()).length;
        return left ? `${left} to fill` : 'Done';
      }),
    ),
  );

  self.onDetails = ko.pureComputed(() => self.step() === 0);
  self.section = ko.pureComputed(() => self.sections[self.step() - 1] || null);
  self.sectionName = ko.pureComputed(() => self.section()?.name || '');
  // Beside the Resources heading: the period its fetched total covers.
  self.sectionPeriod = ko.pureComputed(() =>
    (self.sectionName() === 'Resources' ? self.periodText() || 'No reporting period set in Event details.' : ''));
  self.stepText = ko.pureComputed(() => `Step ${self.step() + 1} of ${SECTIONS.length + 1}`);
  self.hasNext = ko.pureComputed(() => self.step() < SECTIONS.length);
  self.nextText = ko.pureComputed(() => `Next: ${SECTIONS[self.step()]?.[0] || ''}`);
  self.cannotGoNext = ko.pureComputed(locked);
  self.next = () => self.go(self.step() + 1);
  self.back = () => self.go(self.step() - 1);

  self.subtitle = ko.pureComputed(() => {
    if (self.view() === 'home') return homeHq.value()?.name || 'Situation Reports';
    if (self.view() === 'issues') return self.home.heading();
    const d = self.details;
    const bits = [
      d.sitrepNumber() && `SITREP ${d.sitrepNumber()}`,
      d.eventNumber(),
      d.eventName(),
      d.location(),
    ].filter(Boolean);
    return bits.join(' · ') || 'New Situation Report';
  });

  /* ---- the report as it stands ---------------------------------------- */

  const blocks = () => self.sections.flatMap((s) => s.blocks);
  const values = (observables) => Object.fromEntries(Object.entries(observables).map(([key, o]) => [key, o()]));
  /** Which details differ from the previous SITREP's. */
  function changedDetails(details) {
    const was = self.previous()?.details;
    if (!was) return {};
    const differs = (read) => read(details) !== read(was);
    const keys = ['eventName', 'location', 'eventNumber', 'sitrepNumber', 'preparedRole', 'preparedName', 'icName'];
    return {
      ...Object.fromEntries(keys.map((key) => [key, differs((d) => String(d[key] ?? ''))])),
      when: differs(whenText),
      next: differs(nextReportText),
    };
  }

  /** A field as it prints, with what's new since the previous SITREP marked. */
  function printed(b) {
    const prior = self.previous();
    const mark = (marking, html) => (marking ? markNew(marking.before, html, marking.fresh) : html);
    const out = {
      title: b.custom ? b.heading() : b.title,
      titleNew: b.headingNew(),
      custom: b.custom,
      required: b.required,
      include: b.include(),
    };
    if (b.isStats) {
      const period = self.periodText();
      // A new issue's period is always new.
      const html = period && mark(prior && { before: '' }, `<p>${period}</p>`);
      return { ...out, html, images: self.statImages() };
    }
    out.html = mark(b.since(), b.html());
    if (!b.isWarnings) return out;
    return {
      ...out,
      bom: mark(self.bomSince(), self.bom()),
      hazards: self.hazards(),
      previousHazards: prior && (prior.include[b.title] === false ? [] : prior.hazards),
      rivers: writtenRivers(riverData()),
      previousRivers: prior && (prior.include[b.title] === false ? [] : prior.rivers || []),
    };
  }

  self.report = () => ({
    details: values(self.details),
    changed: changedDetails(values(self.details)),
    hqs: self.hqs.selected().map((hq) => ({ id: hq.id, name: hq.name, isZone: hq.isZone() })),
    sections: self.sections.map((s) => ({
      name: s.name,
      untitled: s.untitled,
      blocks: [...s.blocks, ...s.added()].map(printed),
    })),
  });

  /* ---- preview sidebar: 'closed', 'half' the page or 'full' screen ---- */

  self.previewMode = ko.observable('closed');
  self.previewClosed = ko.pureComputed(() => self.previewMode() === 'closed');
  self.previewHalf = ko.pureComputed(() => self.previewMode() === 'half');
  self.previewFull = ko.pureComputed(() => self.previewMode() === 'full');
  self.halfPreview = () => self.previewMode('half');
  self.fullPreview = () => self.previewMode('full');
  self.closePreview = () => self.previewMode('closed');
  self.previewHtml = ko.pureComputed(() => documentHtml(self.report(), { current: self.step() - 1 }));
  self.print = () => deps.print?.();

  /* ---- save, open and publish ------------------------------------------ */

  const dataFile = () => ({
    details: values(self.details),
    eventHq: self.eventHq.value(),
    hqs: self.report().hqs,
    charts: self.charts.filter((c) => c.ticked()).map((c) => c.key),
    fields: {
      ...Object.fromEntries(blocks().filter((b) => !b.isStats).map((b) => [b.title, b.html()])),
      [BOM_HEADING]: self.bom(),
    },
    hazards: self.hazards(),
    rivers: riverData(),
    include: Object.fromEntries(blocks().filter((b) => b.optional).map((b) => [b.title, b.include()])),
    added: self.sections.flatMap((s) =>
      s.added().map((b) => ({ section: s.name, title: b.heading(), html: b.html(), include: b.include() })),
    ),
    previous: self.previous(),
    fresh: self.fresh(),
  });
  /** What gets stored in the Ops Log for this SITREP. */
  self.record = () => recordText(dataFile());
  const savedAs = ko.observable('');
  self.savedText = ko.observable('');
  self.unsaved = () => self.record() !== savedAs();
  const isSaved = () => savedAs(self.record());

  /* ---- checkout: one person edits a SITREP at a time -------------------- */

  // {eventId, number, id}: the SITREP this page has checked out.
  const held = ko.observable(null);
  self.lost = ko.observable(''); // why it can no longer be saved
  self.issueStatus = ko.observable('draft');
  self.isDraft = ko.pureComputed(() => self.issueStatus() === 'draft');
  self.saveText = ko.pureComputed(() => (self.isDraft() ? 'Save draft' : 'Save changes'));
  self.canSave = ko.pureComputed(() => !!held() && !self.lost());
  self.checkoutText = ko.pureComputed(() =>
    (held() && !self.lost() ? `Checked out to you: ${members.label(memberId())}` : ''));
  const takenOver = async (by) => {
    if (by) await members.ready(by);
    self.lost(new CheckoutLostError(by && members.label(by)).message);
  };
  const NO_MEMBER = 'Couldn’t tell your Member ID from the Beacon sign-in, so this can’t be checked out.';

  async function checkout(eventId, number) {
    const id = await store.checkout(eventId, number);
    held({ eventId, number: String(number), id });
    self.lost('');
  }

  /** Check the open SITREP back in, as best it can: failing mustn't hold anyone up. */
  self.release = async () => {
    const mine = held();
    held(null);
    if (!mine) return;
    try {
      await store.release(mine.eventId, mine.number, mine.id);
    } catch (error) {
      console.warn('SITREP Generator: couldn’t check the SITREP back in', error);
    }
  };

  /* What is being saved, while the page waits for it. */
  self.busy = ko.observable('');
  self.autoSaving = ko.observable(false);
  self.inert = ko.pureComputed(() => (self.busy() ? '' : null));
  async function whileBusy(message, action) {
    if (self.busy()) return;
    self.busy(message);
    // The simulated save is instant: show the animation long enough to be seen.
    const shown = new Promise((resolve) => setTimeout(resolve, deps.minBusyMs || 0));
    try {
      await action();
    } finally {
      await shown;
      self.busy('');
    }
  }

  /** The Beacon HQ an SITREP's Ops Log entries go under: a cluster has none. */
  const clusterEntities = new Map(); // cluster id -> the unit found for it
  async function entityFor(hq) {
    if (hq.type !== 'cluster') return hq.id;
    if (clusterEntities.has(hq.id)) return clusterEntities.get(hq.id);
    let failed = null;
    // One at a time: the first that Beacon has will do.
    for (const unit of clusters().find((c) => c.id === hq.id)?.units || []) {
      try {
        const [entity] = (await findUnits([unit], searchHqs)).entities;
        if (!entity) continue;
        clusterEntities.set(hq.id, String(entity.Id));
        return String(entity.Id);
      } catch (error) {
        failed = error;
      }
    }
    throw failed || new Error(`Couldn’t find a unit of ${hq.name} in Beacon to log this against.`);
  }

  // One save at a time: an auto-save must not overlap Save or Publish.
  let saving = Promise.resolve();
  function keep(publish) {
    const done = saving.then(async () => {
      const mine = held();
      if (!mine) throw new Error('This SITREP isn’t checked out to you.');
      const details = values(self.details);
      const text = self.record();
      try {
        const issue = await store.save(mine.eventId, details, text, {
          publish, was: mine.number, memberId: memberId(), checkoutId: mine.id,
          entityId: await entityFor(self.eventHq.value()),
        });
        held({ ...mine, number: issue.sitrepNumber });
        self.issueStatus(issue.status);
        savedAs(text);
      } catch (error) {
        if (error instanceof CheckoutLostError) await takenOver(error.by);
        throw error;
      }
    });
    saving = done.catch(() => {});
    return done;
  }

  /** Every 30 seconds: notice being taken over, and save a changed draft. */
  self.autoSave = async () => {
    const mine = held();
    if (!mine || self.view() !== 'editor' || self.lost()) return;
    try {
      const state = await store.holds(mine.eventId, mine.number, mine.id);
      // Checked in, or out again, while asking: the answer is about an old checkout.
      if (held()?.id !== mine.id) return;
      if (!state.held) {
        await takenOver(state.by);
        return;
      }
      if (!self.isDraft() || !self.unsaved()) return;
      self.autoSaving(true);
      await keep(false);
      self.savedText(`Auto-saved ${moment().format('HH:mm')}`);
    } catch (error) {
      console.error(error);
      self.savedText(`Couldn’t auto-save: ${error.message}`);
    }
    self.autoSaving(false);
  };

  const missingEvent = () => ['eventNumber', 'eventName', 'location'].some((key) => self.problem[key]());
  self.creating = ko.observable(false);
  self.canCreate = ko.pureComputed(() => !self.creating() && !addingUnits() && !!self.eventHq.value() && !missingEvent());
  self.createError = ko.observable('');

  /** Saves the event and its first SITREP, and locks the event's details. */
  self.naming = ko.observable(false); // the New Event popup is open
  self.confirming = ko.observable(false); // asking before the details are fixed
  self.cancelNew = () => {
    self.confirming(false);
    self.naming(false);
  };
  self.askCreate = () => self.confirming(true);
  self.backFromConfirm = () => self.confirming(false);
  self.createEvent = () =>
    whileBusy('Saving…', async () => {
      await createEvent();
      self.confirming(false); // back to the fields if it failed
    });
  async function createEvent() {
    if (self.created() || !self.canCreate()) return;
    if (!memberId()) {
      self.createError(NO_MEMBER);
      return;
    }
    self.creating(true);
    self.createError('');
    try {
      const details = values(self.details);
      const text = self.record();
      const hq = self.eventHq.value();
      const event = await store.create({ hq, eventNumber: details.eventNumber }, details, text, {
        memberId: memberId(),
        entityId: await entityFor(hq),
      });
      try {
        await checkout(event.id, details.sitrepNumber);
      } catch (error) {
        // Or trying again would find the number taken.
        await store.remove(event.id).catch((e) => console.warn('Couldn’t remove the event', e));
        throw error;
      }
      self.eventId(event.id);
      self.issueStatus('draft');
      savedAs(text);
      const number = shownEventNumber(event.eventNumber);
      openEvent = { id: event.id, title: [hq.name, number].filter(Boolean).join(' - '), numberless: !number };
      self.naming(false);
      self.view('editor');
      self.savedText('Event created');
    } catch (error) {
      console.error(error);
      self.createError(error.message);
    }
    self.creating(false);
  }

  /** Save to the event, nothing downloaded. */
  self.save = async () => {
    if (!self.canSave()) return;
    await whileBusy('Saving…', async () => {
      try {
        await keep(false);
        self.savedText(`Saved ${moment().format('HH:mm')}`);
      } catch (error) {
        console.error(error);
        self.savedText(`Couldn’t save: ${error.message}`);
      }
    });
  };

  function show({ details, eventHq, hqs, charts, fields, hazards, rivers = [], include, added, previous, fresh }) {
    self.previous(previous);
    self.fresh(fresh);
    Object.entries(self.details).forEach(([key, observable]) => {
      if (key in details) observable(details[key]);
    });
    self.eventHq.value(eventHq);
    self.hqs.clear();
    self.hqs.error('');
    hqs.forEach((hq) => self.hqs.add({ Id: hq.id, Name: hq.name, EntityTypeId: hq.isZone ? 2 : 1 }));
    self.charts.forEach((c) => c.ticked(charts.includes(c.key)));
    blocks().forEach((b) => b.html(fields[b.title] || ''));
    self.bom(fields[BOM_HEADING] || '');
    self.hazards(hazards);
    self.rivers(rivers.map(riverModel));
    // After the text, which ticks Include by itself.
    blocks().forEach((b) => b.optional && b.title in include && b.include(include[b.title]));
    self.sections.forEach((s) => {
      s.added([]);
      added
        .filter((a) => a.section === s.name)
        .forEach((a) => {
          const block = s.newBlock();
          block.heading(a.title);
          block.html(a.html);
          block.include(a.include);
        });
    });
    self.step(0);
    exportTried(false);
    self.dialog(null);
    self.exported(null);
    self.savedText('');
    self.createError('');
    self.resourcesError('');
    self.resourcesNote('');
    self.closeFetchNotice();
    self.closePreview();
    self.lost('');
    isSaved();
  }

  // Half a record's dates and headquarters are no period to ask Beacon about:
  // count once it is all on the page, afresh even if the period hasn't moved.
  function putOnPage(change) {
    opening(true);
    change();
    wanted = '';
    opening(false);
  }

  /**
   * Turns the SITREP just loaded into the one after it: the next number, dated
   * now, reporting from where the last one’s period ended.
   */
  function startNextIssue({ details, fields, hazards, rivers, include, added }) {
    self.previous({ details, fields, hazards, rivers, include, added });
    self.fresh([]);
    // Red put on by hand goes black with the rest.
    [...blocks(), ...self.sections.flatMap((s) => s.added())]
      .filter((b) => !b.isStats && b.html().includes('<font'))
      .forEach((b) => b.html(uncoloured(b.html())));
    self.bom(uncoloured(self.bom()));
    const d = self.details;
    const at = moment(deps.now || new Date());
    const was = Number(details.sitrepNumber);
    if (was) d.sitrepNumber(String(was + 1));
    if (details.statsTo) d.statsFrom(details.statsTo);
    d.statsTo(at.format(LOCAL));
    d.date(at.format('YYYY-MM-DD'));
    d.time(at.format('HH:mm'));
    d.nextDate(at.format('YYYY-MM-DD'));
    d.nextTime('');
    d.noFurther(false);
  }

  /** Puts a stored record on the page; `next` starts the issue after it. */
  self.load = (text, { next = false } = {}) => {
    const saved = readRecord(text);
    if (!saved) throw new Error('That SITREP couldn’t be read.');
    putOnPage(() => {
      show(saved);
      if (next) startNextIssue(saved);
    });
  };

  /** The popup for a new event, over a blank SITREP on the first screen's HQ. */
  self.newEvent = () => {
    putOnPage(() => {
      // Ticks the user put on empty fields don't come off by themselves.
      blocks().forEach((b) => b.optional && b.include(false));
      self.eventId(null);
      show({
        details: freshDetails(),
        eventHq: null,
        hqs: [],
        charts: TICKED,
        fields: {},
        hazards: [],
        rivers: [],
        include: {},
        added: [],
        previous: null,
        fresh: [],
      });
      self.issueStatus('draft');
    });
    self.naming(true);
    const hq = homeHq.value();
    return hq ? self.chooseEventHq(hq).then(isSaved) : Promise.resolve();
  };

  // The event whose SITREP is open: Back goes to its list.
  let openEvent = null;
  self.backText = ko.pureComputed(() => self.details.eventNumber() || self.details.eventName());

  async function open(event, number, view) {
    const text = await store.load(event.id, number);
    self.load(text);
    self.eventId(event.id);
    const issue = (await store.issues(event.id)).find((i) => i.sitrepNumber === String(number));
    self.issueStatus(issue.status);
    openEvent = { id: event.id, title: event.title, numberless: event.numberless };
    self.view(view);
  }

  async function attempt(action) {
    self.home.error('');
    try {
      await action();
    } catch (error) {
      console.error(error);
      self.home.error(error.message);
    }
  }

  const viewIssue = (event, number) =>
    attempt(() => whileBusy('Opening…', async () => {
      self.home.leave();
      await self.release();
      await open(event, number, 'view');
    }));

  /** Editing checks the SITREP out, asking first if someone else has it. */
  const editIssue = (event, number) =>
    attempt(async () => {
      if (!memberId()) throw new Error(NO_MEMBER);
      const issue = (await store.issues(event.id)).find((i) => i.sitrepNumber === String(number));
      if (!issue) {
        await self.home.reload(); // show what is there now
        throw new Error(`SITREP ${number} no longer exists.`);
      }
      const take = () =>
        attempt(() =>
          whileBusy('Opening…', async () => {
            self.home.leave();
            await self.release();
            // Before loading it, so that nobody can change it in between.
            await checkout(event.id, number);
            try {
              await open(event, number, 'editor');
            } catch (error) {
              await self.release();
              throw error;
            }
          }),
        );
      if (!issue.checkedOutBy || issue.checkedOutBy === memberId()) return take();
      await members.ready(issue.checkedOutBy);
      self.home.ask({
        heading: 'Take over this SITREP?',
        subject: `SITREP ${number}`,
        effect: `is checked out by ${members.label(issue.checkedOutBy)}. Editing it will override them, and any data they haven’t saved may be lost.`,
        button: 'Take over',
        action: take,
      });
    });

  /** The next issue is saved as a draft straight away, and checked out. */
  const nextIssue = (event) =>
    attempt(async () => {
      if (!memberId()) throw new Error(NO_MEMBER);
      const text = await store.load(event.id, event.latest.sitrepNumber);
      await self.release();
      self.load(text, { next: true });
      const details = values(self.details);
      const record = self.record();
      const made = await store.save(event.id, details, record, {
        was: null, memberId: memberId(), entityId: await entityFor(self.eventHq.value()),
      });
      self.eventId(event.id);
      await checkout(event.id, made.sitrepNumber);
      self.issueStatus('draft');
      savedAs(record);
      openEvent = { id: event.id, title: event.title, numberless: event.numberless };
      self.view('editor');
    });

  self.home = homeVM({
    store,
    hq: homeHq,
    show: (screen) => self.view(screen),
    memberId,
    who: members.label,
    open: {
      newEvent: async () => {
        await self.release();
        await self.newEvent();
      },
      edit: editIssue,
      next: (event) => whileBusy('Creating the draft…', () => nextIssue(event)),
      view: viewIssue,
    },
  });

  /** Leave the editor for where it was opened from. A draft saves itself on the way. */
  self.backToList = async () => {
    await self.autoSave();
    if (self.view() === 'editor' && self.unsaved() && deps.confirm && !deps.confirm('Leave without saving your changes?')) {
      return;
    }
    // Held over the page: it is checked in, so nothing typed now would be saved.
    await whileBusy('Opening…', async () => {
      await self.release();
      await self.home.showEvent(openEvent);
    });
  };
  self.backToIssues = () =>
    whileBusy('Opening…', async () => {
      await self.release();
      await self.home.reload();
    });
  self.editViewed = () => editIssue(self.home.current(), self.details.sitrepNumber());

  // The names of the files just exported, while the popup about them is open.
  self.exported = ko.observable(null);
  self.closeExported = () => self.exported(null);
  self.exporting = ko.observable(false);
  self.canExport = ko.pureComputed(() => !self.exporting());

  /** The first step with something still to fill, or -1. */
  const firstMissing = () => {
    if (!self.created() || toFill()) return 0;
    const i = self.sections.findIndex((s) => s.blocks.some((b) => b.problem()));
    return i < 0 ? -1 : i + 1;
  };

  // Why the last Export did nothing, until what was missing is filled.
  const exportTried = ko.observable(false);
  self.exportError = ko.pureComputed(() =>
    exportTried() && firstMissing() >= 0 ? 'Cannot publish yet. Missing required fields' : '',
  );

  /** Publishes the SITREP, and downloads it as Word and PDF. */
  self.publish = async () => {
    if (!self.canExport() || self.lost()) return;
    const missing = firstMissing();
    if (missing >= 0) {
      exportTried(true);
      self.step(missing);
      return;
    }
    exportTried(false);
    self.exporting(true);
    self.busy('Publishing…');
    const shown = new Promise((resolve) => setTimeout(resolve, deps.minBusyMs || 0));
    let published = null;
    self.savedText('Publishing…');
    try {
      const report = self.report();
      const files = [
        ['docx', await buildDocx(await deps.loadShell(), report)],
        ['pdf', await buildPdf(report, await deps.loadPdfAssets())],
      ];
      await keep(true); // only once there are files to hand over
      const names = files.map(([extension, content]) => {
        const name = fileName(report.details, extension);
        deps.download(name, content, extension);
        return name;
      });
      published = { word: names[0], pdf: names[1] };
      self.savedText('Published');
    } catch (error) {
      console.error(error);
      self.savedText(`Couldn’t publish the SITREP: ${error.message}`);
    }
    await shown;
    self.busy('');
    self.exporting(false);
    if (published) self.exported(published);
  };
}
