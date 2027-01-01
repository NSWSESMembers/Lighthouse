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
import { dataFileText, readDataFile } from '../lib/dataFile.js';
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
  location: 'Event Location',
  eventNumber: 'Event Number',
  sitrepNumber: 'SITREP Number',
  date: 'SITREP Date',
  time: 'SITREP Time',
  statsFrom: 'Reporting Period From',
  statsTo: 'Reporting Period To',
};

/**
 * The SITREP Generator page (pages/sitrepgenerator.html), a Community Project
 * opened from Beacon's Lighthouse menu: event details, then the report's
 * sections of rich text fields.
 *
 * @param {object} [deps]
 * @param {string|null} [deps.hqName]  the HQ selected in Beacon
 * @param {string} [deps.guideUrl]  the user guide for this build
 * @param {{host: string, userId: string, hqIds?: string[]}} [deps.params]
 * @param {object} [deps.client]  BeaconClient (events.search; entities.search, .children and .get; job.search; team.search)
 * @param {(title: string, data: object) => string} [deps.drawChart]  a pie as an image URL
 * @param {(message: object) => Promise<object>} [deps.sendMessage]  to the background script
 * @param {(url: string) => Promise<boolean>} [deps.requestPermission]  called from a click
 * @param {typeof fetch} [deps.fetchImpl]
 * @param {Date} [deps.now]
 * @param {(name: string, content: Uint8Array|string, extension: string) => void} [deps.download]
 * @param {() => Promise<ArrayBuffer>} [deps.loadShell]  the Word template shell
 * @param {() => Promise<{logo: string, fonts: object}>} [deps.loadPdfAssets]
 * @param {(question: string) => boolean} [deps.confirm]
 * @param {() => void} [deps.print]
 */
export function SitrepGeneratorPageVM(deps = {}) {
  const self = this;
  const now = moment(deps.now || new Date());
  const LOCAL = 'YYYY-MM-DDTHH:mm'; // as datetime-local inputs have it
  const draw = deps.drawChart || drawChart;

  self.pageTitle = 'Lighthouse - SITREP Generator';
  self.guideUrl = deps.guideUrl || 'https://lighthouse.ses.nsw.gov.au/guides/sitrep/';
  self.eventNames = EVENT_NAMES;

  self.details = {
    eventName: ko.observable(''),
    location: ko.observable(deps.hqName || ''),
    eventNumber: ko.observable(''),
    sitrepNumber: ko.observable('1'),
    date: ko.observable(now.format('YYYY-MM-DD')),
    time: ko.observable(now.format('HH:mm')),
    preparedRole: ko.observable(''),
    preparedName: ko.observable(''),
    icName: ko.observable(''),
    // The report's closing line: when the next one is due, or that none is.
    nextDate: ko.observable(now.format('YYYY-MM-DD')),
    nextTime: ko.observable(''),
    noFurther: ko.observable(false),
    // The reporting period: what the statistics count.
    statsFrom: ko.observable(now.clone().subtract(24, 'hours').format(LOCAL)),
    statsTo: ko.observable(now.format(LOCAL)),
  };

  self.token = ko.observable(null);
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

  /* The headquarters the report covers. */
  self.hqs = hqPicker({
    search: async (query) => (await deps.client.entities.search(encodeURIComponent(query), ctx())).results,
    children: (id) => deps.client.entities.children(id, ctx()),
  });

  // The HQ in focus in Beacon is included from the start.
  const focusId = deps.params?.hqIds?.[0];
  if (focusId && deps.hqName) self.hqs.add({ Id: focusId, Name: deps.hqName });

  // Once Beacon can be asked, find out whether it is a zone (or what it's called).
  let asked = false;
  let loaded = false;
  self.setToken = async (token) => {
    self.token(token);
    if (asked || !focusId || !token) return;
    asked = true;
    try {
      const entity = await deps.client.entities.get(focusId, ctx());
      if (!entity) return;
      // Named above unless the menu sent none; a list the user emptied stays so.
      if (!deps.hqName && !loaded) self.hqs.add(entity);
      else self.hqs.learn(entity);
    } catch (error) {
      console.error('SITREP Generator: couldn’t look up the selected HQ', error);
    }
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
  // The sections open once Event details is filled.
  self.go = (step) => {
    if (step >= 0 && step <= SECTIONS.length && (!step || !toFill())) self.step(step);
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
    return end && self.details.statsFrom() === end ? 'Automatically set to last end of reporting date for imported previous SITREP' : '';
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
    disabled: ko.pureComputed(() => index > 0 && toFill() > 0),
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
  self.cannotGoNext = ko.pureComputed(() => toFill() > 0);
  self.next = () => self.go(self.step() + 1);
  self.back = () => self.go(self.step() - 1);

  self.subtitle = ko.pureComputed(() => {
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

  /* ---- save, load and export ------------------------------------------ */

  const dataFile = () => ({
    details: values(self.details),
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
  // What closing the page would lose. The date and time alone are not work.
  const snapshot = () => {
    const { details, hqs, charts, fields, hazards, rivers, include, added, previous, fresh } = dataFile();
    const defaulted = ['date', 'time', 'nextDate', 'statsFrom', 'statsTo'];
    const typed = Object.entries(details).filter(([key]) => !defaulted.includes(key));
    return JSON.stringify([typed, hqs.map((hq) => hq.id), charts, fields, hazards, rivers, include, added, previous, fresh]);
  };
  const savedAs = ko.observable(snapshot());
  self.savedText = ko.observable('');
  self.unsaved = () => snapshot() !== savedAs();

  /** Save draft: just the data file. */
  self.save = () => {
    deps.download(fileName(values(self.details), 'sitrep.json'), dataFileText(dataFile()), 'sitrep.json');
    savedAs(snapshot());
    self.savedText(`Draft downloaded ${moment().format('HH:mm')}`);
  };

  function show({ details, hqs, charts, fields, hazards, rivers = [], include, added, previous, fresh }) {
    self.previous(previous);
    self.fresh(fresh);
    Object.entries(self.details).forEach(([key, observable]) => {
      if (key in details) observable(details[key]);
    });
    loaded = true;
    self.hqs.clear();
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
    savedAs(snapshot());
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

  self.openFile = async (file, { next = false } = {}) => {
    if (!file) return;
    const saved = readDataFile(await file.text());
    if (saved && self.unsaved() && deps.confirm && !deps.confirm('Replace what you’ve written with this file?')) return;
    if (saved) {
      opening(true);
      show(saved);
      if (next) startNextIssue(saved);
      // Then count the period as it now stands, afresh even if it hasn't moved.
      wanted = '';
      opening(false);
    }
    self.savedText(saved ? `Loaded ${file.name}` : 'That isn’t a SITREP data file');
  };

  // The names of the files just exported, while the popup about them is open.
  self.exported = ko.observable(null);
  self.closeExported = () => self.exported(null);
  self.exporting = ko.observable(false);
  self.canExport = ko.pureComputed(() => !self.exporting());

  /** The first step with something still to fill, or -1. */
  const firstMissing = () => {
    if (toFill()) return 0;
    const i = self.sections.findIndex((s) => s.blocks.some((b) => b.problem()));
    return i < 0 ? -1 : i + 1;
  };

  // Why the last Export did nothing, until what was missing is filled.
  const exportTried = ko.observable(false);
  self.exportError = ko.pureComputed(() =>
    exportTried() && firstMissing() >= 0 ? 'Cannot export yet. Missing required fields' : '',
  );

  /** Word, PDF and the data file. All three are built before any is saved. */
  self.export = async () => {
    if (!self.canExport()) return;
    const missing = firstMissing();
    if (missing >= 0) {
      exportTried(true);
      self.step(missing);
      return;
    }
    exportTried(false);
    self.exporting(true);
    self.savedText('Exporting…');
    try {
      const report = self.report();
      const data = dataFileText(dataFile());
      const written = snapshot();
      const files = [
        ['docx', await buildDocx(await deps.loadShell(), report)],
        ['pdf', await buildPdf(report, await deps.loadPdfAssets())],
        ['sitrep.json', data],
      ];
      const names = files.map(([extension, content]) => {
        const name = fileName(report.details, extension);
        deps.download(name, content, extension);
        return name;
      });
      self.exported({ word: names[0], pdf: names[1], data: names[2] });
      savedAs(written);
      self.savedText('Exported Word, PDF and data file');
    } catch (error) {
      console.error(error);
      self.savedText('Couldn’t export the SITREP');
    }
    self.exporting(false);
  };
}
