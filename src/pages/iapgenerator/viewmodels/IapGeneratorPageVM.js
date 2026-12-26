/* eslint-disable @typescript-eslint/no-this-alias */
import ko from 'knockout';
import moment from 'moment';
import {
  OBJECTIVE_PRESETS,
  BLANK_TEMPLATE,
  EVENT_TYPES,
  LOCAL_TEMPLATES,
  PRIORITIES,
  SECTIONS,
  findTemplate,
  DEFAULT_CONTACTS,
  contactName,
} from '../lib/templates.js';
import { hqSearch } from '../lib/hqSearch.js';
import { blockFields, objectiveFields, requiredMissing } from '../lib/required.js';
import { placeFloodPart } from '../lib/floodWording.js';
import { contactProblem, locationProblem, needText, personProblem, radioProblem, emptyContact, emptyLocation, emptyPerson, emptyRadio, planFromTemplate, textBlock } from '../lib/plan.js';
import { documentHtml, fileName } from '../lib/document.js';
import { buildDocx } from '../lib/docx.js';
import { escapeHtml, sanitise } from '../lib/richText.js';
import { buildPdf } from '../lib/pdf.js';
import { dataFileText, readDataFile } from '../lib/dataFile.js';
import { SituationGeneratorVM } from './SituationGeneratorVM.js';
import { WarningsGeneratorVM, withLinks } from './WarningsGeneratorVM.js';

const REQUIRED = [
  ['date', 'Date'],
  ['time', 'Time'],
  ['location', 'Event Location / Headquarters'],
  ['number', 'Event number'],
  ['type', 'Event type'],
  ['issue', 'Issue number'],
];

/** A list of rows of plain strings (radio channels, contacts, locations, key personnel). */
function rowList(rows, emptyRow, decorate) {
  const list = ko.observableArray();
  const make = (data) => {
    const row = {};
    Object.keys(emptyRow()).forEach((key) => (row[key] = ko.observable(data[key] || '')));
    row.remove = () => list.remove(row);
    if (decorate) decorate(row);
    return row;
  };
  list(rows.map(make));
  list.add = () => list.push(make(emptyRow()));
  list.data = () =>
    list().map((row) => Object.fromEntries(Object.keys(emptyRow()).map((key) => [key, row[key]()])));
  return list;
}

/**
 * Writing in a block ticks Include; emptying it again unticks it. Blocks the
 * user added have no tick: they are always in until removed.
 */
function includeAsTyped(block) {
  if (block.custom) return;
  const rows = [block.locations, block.radio, block.contacts].filter(Boolean);
  const filled = (values) => values.some((v) => v.trim());
  const written = ko.pureComputed(
    () =>
      !!block.html() ||
      !!block.genericLinks?.() ||
      rows.some((list) => list.data().some((row) => filled(Object.values(row)))) ||
      // A role alone doesn't count: the list starts with one.
      !!block.personnel?.data().some((p) => filled([p.name, p.phone])),
  );
  written.subscribe(block.include);
}

function blockModel(data, removeFrom) {
  const block = {
    kind: data.kind,
    hint: data.hint,
    locked: data.locked,
    custom: data.custom,
    title: ko.observable(data.title),
    html: ko.observable(data.html),
    include: ko.observable(data.include),
    focus: ko.observable(false),
    // The template settings rewrite part of it: the page says so under it.
    regenerates: ko.observable(false),
    isText: data.kind === 'text',
    isPriorities: data.kind === 'priorities',
    isComms: data.kind === 'comms',
    generator: data.generator || null,
    priorities: PRIORITIES,
    radio: null,
    contacts: null,
    locations: null,
    personnel: null,
    genericLinks: null,
    offersLinks: 'genericLinks' in data,
  };
  if (data.kind === 'comms') {
    block.radio = rowList(data.radio, emptyRadio, (row) => {
      row.problem = ko.pureComputed(() => radioProblem({ area: row.area(), channel: row.channel() }));
    });
    block.contacts = rowList(data.contacts, emptyContact, (row) => {
      row.problem = ko.pureComputed(() => contactProblem({ name: row.name(), phone: row.phone(), email: row.email() }));
    });
  }
  if (data.locations) {
    block.locations = rowList(data.locations, emptyLocation, (row) => {
      row.problem = ko.pureComputed(() => locationProblem({ name: row.name() }));
    });
  }
  if (data.personnel) {
    block.personnel = rowList(data.personnel, emptyPerson, (row) => {
      row.problem = ko.pureComputed(() => personProblem({ role: row.role(), name: row.name(), phone: row.phone() }));
    });
  }
  if ('genericLinks' in data) block.genericLinks = ko.observable(!!data.genericLinks);
  if (!block.locked && !block.isPriorities) includeAsTyped(block);
  block.remove = () => removeFrom.remove(block);
  block.problem = ko.pureComputed(() => needText(blockFields(block.data())));
  block.data = () => ({
    kind: block.kind,
    title: block.title(),
    html: block.html(),
    hint: block.hint,
    include: block.include(),
    locked: block.locked,
    custom: block.custom,
    ...(block.generator && { generator: block.generator }),
    ...(block.genericLinks && { genericLinks: block.genericLinks() }),
    ...(block.radio && { radio: block.radio.data(), contacts: block.contacts.data() }),
    ...(block.locations && { locations: block.locations.data() }),
    ...(block.personnel && { personnel: block.personnel.data() }),
  });
  return block;
}

/**
 * The IAP Generator page (pages/iapgenerator.html), a Community Project
 * opened from Beacon's Lighthouse menu: event details and a template, then a
 * step for each SMEACS section, with a live preview that exports to Word or
 * prints to PDF. The plan is sent nowhere and not kept in the browser;
 * Beacon is only asked for headquarters (the Controlling HQ search) and
 * incident numbers (the Situation generator).
 *
 * @param {object} [deps]
 * @param {object} [deps.client]  BeaconClient (entities.search, job.summary)
 * @param {{host: string, userId: string, hqIds: string[]}} [deps.params]  parsePageParams()
 * @param {string} [deps.hqName]  the HQ selected in Beacon, prefills the event location
 * @param {string} [deps.guideUrl]  the user guide for this build
 * @param {(message: object) => Promise<object>} [deps.sendMessage]  to the background script
 * @param {(url: string) => Promise<boolean>} [deps.requestPermission]  called from a click
 * @param {typeof fetch} [deps.fetchImpl]
 * @param {Date} [deps.now]  prefills the date and time
 * @param {(name: string, content: Uint8Array|string, extension: string) => void} [deps.download]  saves a file
 * @param {() => Promise<{logo: string, fonts: object}>} [deps.loadPdfAssets]
 * @param {(question: string) => boolean} [deps.confirm]
 * @param {() => Promise<ArrayBuffer>} [deps.loadShell]  the Word template to fill
 * @param {() => void} [deps.print]
 */
export function IapGeneratorPageVM(deps = {}) {
  const self = this;
  const now = moment(deps.now || new Date());

  self.pageTitle = 'Lighthouse - IAP Generator';
  self.guideUrl = deps.guideUrl || 'https://lighthouse.ses.nsw.gov.au/guides/iap/';
  self.eventTypes = EVENT_TYPES;
  self.localTemplates = LOCAL_TEMPLATES;

  self.details = {
    date: ko.observable(now.format('YYYY-MM-DD')),
    time: ko.observable(now.format('HH:mm')),
    location: ko.observable(deps.hqName || ''),
    number: ko.observable(''),
    type: ko.observable(''),
    issue: ko.observable('1'),
    // Authorisation: optional.
    preparedRole: ko.observable(''),
    preparedName: ko.observable(''),
    icName: ko.observable(''),
  };
  const detailsData = () =>
    Object.fromEntries(Object.entries(self.details).map(([key, value]) => [key, String(value() || '')]));

  self.step = ko.observable(0); // 0 is Event details, 1-6 the SMEACS sections
  self.templateId = ko.observable(null); // applied
  self.chosenId = ko.observable(null); // ticked on the Event details step
  self.pendingId = ko.observable(null); // waiting on "replace what you've written?"
  self.tried = ko.observable(false);
  self.ready = ko.pureComputed(() => !!self.templateId());

  self.objectives = ko.observableArray([]);
  // The applied template's own settings.
  self.settings = ko.observableArray([]);

  async function searchEntities(query) {
    const { host, userId } = deps.params;
    const found = await deps.client.entities.search(encodeURIComponent(query), { host, userId, token: self.token() });
    return found.results;
  }

  function fillSettings(id, saved = {}) {
    const settings = (findTemplate(id)?.settings || []).map((setting) => ({
      key: setting.key,
      label: setting.label,
      placeholder: setting.placeholder || '',
      options: setting.options || [],
      isCheckbox: setting.type === 'checkbox',
      isChoice: setting.type === 'choice',
      isText: setting.type === 'text',
      isHq: setting.type === 'hq',
      showWhen: setting.showWhen,
      value: ko.observable(setting.key in saved ? saved[setting.key] : setting.value),
    }));
    settings.forEach((setting) => {
      if (setting.isHq) setting.hq = hqSearch(setting.value, searchEntities);
      const other = settings.find((s) => s.key === setting.showWhen?.key);
      setting.shown = ko.pureComputed(() => !other || other.value() === setting.showWhen.value);
    });
    self.settings(settings);
    writeSettingsWording(id);
    settings.forEach((setting) => setting.value.subscribe(() => writeSettingsWording(id)));
  }

  // Only a change of setting rewrites anything, so hand edits last until then.
  function writeSettingsWording(id) {
    const { settingsParts, settingsText, settingsRows } = findTemplate(id) || {};
    if (!settingsParts) return;
    const values = Object.fromEntries(self.settings().map((s) => [s.key, s.value()]));
    self.sections
      .flatMap((s) => s.blocks())
      .filter((block) => !block.custom && settingsParts[block.title()])
      .forEach((block) => {
        const part = settingsParts[block.title()].text(values);
        const changed = block.writtenPart !== undefined && block.writtenPart !== part;
        if (changed) block.html(placeFloodPart(block.title(), block.html(), part));
        block.writtenPart = part;
        block.regenerates(true);
      });
    self.sections
      .flatMap((s) => s.blocks())
      .filter((block) => !block.custom && settingsText?.[block.title()])
      .forEach((block) => {
        const text = settingsText[block.title()](values);
        // Still as last written, so nobody's edit is lost.
        if (block.html() === block.writtenText) block.html(text);
        block.writtenText = text;
      });
    if (settingsRows) {
      const rows = settingsRows(values);
      self.sections
        .flatMap((s) => s.blocks())
        .filter((block) => block.radio)
        .forEach((block) => writeSettingsRows(block, rows));
    }
  }

  // As with the wording, only a change of setting touches the rows, so a
  // loaded plan, or a row the user removed, is left alone until then.
  function writeSettingsRows(block, rows) {
    const next = JSON.stringify(rows);
    const changed = block.writtenRows !== undefined && block.writtenRows !== next;
    block.writtenRows = next;
    if (!changed) return;
    // New ones go at the top of their list, in the order given.
    const placed = {};
    rows.forEach(({ list, column, suffix, name }) => {
      const found = block[list]().find((row) => row[column]().endsWith(suffix));
      if (name && found) found[column](name);
      else if (name) {
        block[list].add();
        const row = block[list].pop();
        row[column](name);
        block[list].splice(placed[list] || 0, 0, row);
      } else if (found) {
        // Keep a row someone has put a channel or number on.
        const others = Object.entries(found).filter(([key, v]) => key !== column && ko.isWriteableObservable(v));
        if (others.every(([, v]) => !v().trim())) found.remove();
      }
      if (name) placed[list] = (placed[list] || 0) + 1;
    });
  }

  function strategyModel(list, html) {
    const strategy = { html: ko.observable(html) };
    strategy.remove = () => list.remove(strategy);
    return strategy;
  }
  function objectiveModel({ name, strategies }) {
    const objective = { name: ko.observable(name), strategies: ko.observableArray([]) };
    objective.strategies(strategies.map((html) => strategyModel(objective.strategies, html)));
    objective.addStrategy = () => objective.strategies.push(strategyModel(objective.strategies, ''));
    objective.remove = () => self.objectives.remove(objective);
    objective.problem = ko.pureComputed(() =>
      needText(
        objectiveFields({ name: objective.name(), strategies: objective.strategies().map((s) => s.html()) }),
      ),
    );
    return objective;
  }
  self.addObjective = () => self.objectives.push(objectiveModel({ name: '', strategies: [''] }));
  self.objectivesProblem = ko.pureComputed(() =>
    self.objectives().length ? '' : 'You need to add at least one objective.',
  );
  self.presetsOpen = ko.observable(false);
  self.openPresets = () => self.presetsOpen(true);
  self.closePresets = () => self.presetsOpen(false);
  self.presets = OBJECTIVE_PRESETS.map(([name, strategies]) => ({
    name,
    preview: `<ul>${strategies.map((html) => `<li>${html}</li>`).join('')}</ul>`,
    add: () => self.objectives.push(objectiveModel({ name, strategies })),
  }));

  self.sections = SECTIONS.map((section, i) => {
    const blocks = ko.observableArray([]);
    const isExecution = section.name === 'Execution';
    const model = {
      ...section,
      number: i + 1,
      isExecution,
      blocks,
      // Execution shows the priorities above the objectives, other blocks below.
      leading: ko.pureComputed(() => (isExecution ? blocks().filter((b) => b.isPriorities) : blocks())),
      trailing: ko.pureComputed(() => (isExecution ? blocks().filter((b) => !b.isPriorities) : [])),
      addBlock: () => {
        const block = blockModel(textBlock('', '', { custom: true }), blocks);
        blocks.push(block);
        ko.tasks.runEarly(); // render the block before focusing its heading
        block.focus(true);
      },
    };
    return model;
  });

  const contentData = () => ({
    settings: Object.fromEntries(self.settings().map((s) => [s.key, s.value()])),
    sections: self.sections.map((s) => s.blocks().map((b) => b.data())),
    objectives: self.objectives().map((o) => ({ name: o.name(), strategies: o.strategies().map((s) => s.html()) })),
  });
  self.plan = ko.pureComputed(() => ({
    details: detailsData(),
    ...(self.ready() ? contentData() : { sections: null, objectives: [] }),
  }));

  let applied = ''; // the content as the template filled it
  function fill(content) {
    self.sections.forEach((s, i) => s.blocks(content.sections[i].map((b) => blockModel(b, s.blocks))));
    self.objectives(content.objectives.map(objectiveModel));
  }
  function apply(id) {
    fill(planFromTemplate(id));
    fillSettings(id);
    fillController();
    fillContacts();
    applied = JSON.stringify(contentData());
    self.exportTried(false);
    self.templateId(id);
    self.pendingId(null);
  }

  // The key personnel's Incident Controller takes the name from Event details,
  // until a different one is typed there.
  let filledName = '';
  function fillController() {
    const name = self.details.icName();
    self.sections
      .flatMap((s) => s.blocks())
      .flatMap((b) => (b.personnel ? b.personnel() : []))
      .filter((p) => p.role() === 'Incident Controller' && (!p.name() || p.name() === filledName))
      .forEach((p) => p.name(name));
    filledName = name;
  }
  // The default contacts are named for the Event location, unless renamed.
  let filledLocation = '';
  function fillContacts() {
    const location = self.details.location().trim();
    const contacts = self.sections.flatMap((s) => s.blocks()).flatMap((b) => (b.contacts ? b.contacts() : []));
    DEFAULT_CONTACTS.forEach((template) => {
      const earlier = [template, contactName(template, filledLocation)];
      contacts.filter((c) => earlier.includes(c.name())).forEach((c) => c.name(contactName(template, location)));
    });
    filledLocation = location;
  }
  // Filling these in isn't the user's writing: don't warn about replacing it.
  const refill = (fill) => () => {
    const untouched = applied && JSON.stringify(contentData()) === applied;
    fill();
    if (untouched) applied = JSON.stringify(contentData());
  };
  self.details.icName.subscribe(refill(fillController));
  self.details.location.subscribe(refill(fillContacts));

  /* ---- Event details step ------------------------------------------- */

  const card = (template) => ({
    ...template,
    selected: ko.pureComputed(() => self.chosenId() === template.id),
    choose: () => {
      self.chosenId(template.id);
      const current = self.templateId();
      if (current === template.id) return self.pendingId(null);
      if (current && JSON.stringify(contentData()) !== applied) return self.pendingId(template.id);
      return apply(template.id);
    },
  });
  self.templateCards = LOCAL_TEMPLATES.map(card);
  self.blankCard = card(BLANK_TEMPLATE);
  self.keepChanges = () => {
    self.chosenId(self.templateId());
    self.pendingId(null);
  };
  self.replaceChanges = () => apply(self.pendingId());

  // Another HQ running the floods has to be named.
  function needsControllingHq() {
    const values = Object.fromEntries(self.settings().map((s) => [s.key, s.value()]));
    return values.floodControl === 'Another HQ' && !String(values.floodControlHq || '').trim();
  }
  // What to say under each Event details field, and under the Controlling HQ.
  self.detailProblem = Object.fromEntries(
    REQUIRED.map(([key, label]) => [
      key,
      ko.pureComputed(() => needText([!String(self.details[key]() || '').trim() && label])),
    ]),
  );
  self.hqProblem = ko.pureComputed(() => needText([needsControllingHq() && 'Controlling HQ']));
  self.missing = ko.pureComputed(() =>
    [
      ...REQUIRED.filter(([key]) => !String(self.details[key]() || '').trim()).map(([, label]) => label),
      ...(needsControllingHq() ? ['Controlling HQ'] : []),
    ],
  );
  self.errorText = ko.pureComputed(() => {
    if (!self.tried()) return '';
    const missing = self.missing();
    return [
      missing.length ? `Still to fill: ${missing.join(', ')}.` : '',
      self.chosenId() ? '' : 'Choose a template or Blank SMEACS.',
    ]
      .filter(Boolean)
      .join(' ');
  });
  self.startText = ko.pureComputed(() => (self.ready() ? 'Next: Situation' : 'Start the plan'));
  self.start = () => {
    self.tried(true);
    if (self.missing().length || !self.chosenId()) return;
    if (!self.ready()) apply(self.chosenId());
    self.step(1);
  };

  /* ---- navigation ---------------------------------------------------- */

  self.onDetails = ko.pureComputed(() => self.step() === 0);
  self.currentSection = ko.pureComputed(() => self.sections[self.step() - 1] || null);
  self.back = () => self.step(Math.max(0, self.step() - 1));
  self.next = () => self.step(Math.min(SECTIONS.length, self.step() + 1));
  self.isLast = ko.pureComputed(() => self.step() === SECTIONS.length);
  self.nextText = ko.pureComputed(() => `Next: ${SECTIONS[self.step()] ? SECTIONS[self.step()].name : ''}`);

  const stepModel = (index, letter, name, status) => ({
    letter,
    name,
    status: ko.pureComputed(status),
    current: ko.pureComputed(() => self.step() === index),
    done: ko.pureComputed(() => self.step() > index),
    disabled: ko.pureComputed(() => index > 0 && !self.ready()),
    select: () => {
      if (index && needsControllingHq()) {
        self.tried(true);
        return self.step(0);
      }
      return self.step(index);
    },
  });
  self.startStep = stepModel(0, '1', 'Event details', () => {
    const missing = self.missing().length;
    if (missing) return `${missing} to fill`;
    return self.ready() ? 'Done' : 'Choose a template';
  });
  self.steps = self.sections.map((section) =>
    stepModel(section.number, section.letter, section.name, () => {
      if (!self.ready()) return 'After event details';
      const on = section.blocks().filter((b) => b.include()).length;
      const blocks = `${on} ${on === 1 ? 'block' : 'blocks'}`;
      return section.isExecution ? `${self.objectives().length} objectives, ${blocks}` : blocks;
    }),
  );

  self.subtitle = ko.pureComputed(() => {
    const d = detailsData();
    const bits = [d.issue && `Issue ${d.issue}`, d.number, d.type, d.location].filter(Boolean);
    return bits.join(' · ') || 'New Incident Action Plan';
  });
  self.templateName = ko.pureComputed(() => {
    const template = findTemplate(self.templateId());
    if (!template) return 'No template chosen yet';
    return `Template: ${template.name}${template.id === BLANK_TEMPLATE.id ? '' : ' (Local)'}`;
  });
  self.previewHtml = ko.pureComputed(() => documentHtml(self.plan(), { current: self.step() - 1 }));

  /* ---- generators ---------------------------------------------------- */

  self.token = ko.observable(null);
  self.setToken = (token) => self.token(token);
  self.generator = ko.observable(null); // the open generator window
  self.closeGenerator = () => {
    if (self.generator()) self.generator().dispose();
    self.generator(null);
    self.warnings(null);
  };
  self.warnings = ko.observable(null); // the open warnings window
  self.openGenerator = (block) => {
    self.closeGenerator();
    if (block.generator === 'warnings') {
      self.warnings(
        new WarningsGeneratorVM({
          params: deps.params,
          sendMessage: deps.sendMessage,
          requestPermission: deps.requestPermission,
          fetchImpl: deps.fetchImpl,
          insert: (links) => block.html(sanitise(withLinks(block.html(), links))),
          close: self.closeGenerator,
        }),
      );
      return;
    }
    self.generator(
      new SituationGeneratorVM({
        client: deps.client,
        params: deps.params,
        token: self.token,
        details: self.details,
        now: deps.now,
        insert: (text) => block.html(escapeHtml(text)),
        close: self.closeGenerator,
      }),
    );
  };

  /* ---- preview sidebar: 'closed', 'half' the page or 'full' screen ---- */

  self.previewMode = ko.observable('closed');
  self.previewClosed = ko.pureComputed(() => self.previewMode() === 'closed');
  self.previewHalf = ko.pureComputed(() => self.previewMode() === 'half');
  self.previewFull = ko.pureComputed(() => self.previewMode() === 'full');
  self.halfPreview = () => self.previewMode('half');
  self.fullPreview = () => self.previewMode('full');
  self.closePreview = () => self.previewMode('closed');

  /* ---- save and export ----------------------------------------------- */

  const snapshot = () => JSON.stringify(self.plan());
  const savedAs = ko.observable('');
  self.savedText = ko.observable('');
  self.unsaved = () => self.ready() && snapshot() !== savedAs();

  const dataFileOf = (plan) => dataFileText({ ...plan, templateId: self.templateId() });
  /** Save draft: just the data file. */
  self.save = () => {
    const plan = self.plan();
    deps.download(fileName(plan.details, 'iap.json'), dataFileOf(plan), 'iap.json');
    savedAs(snapshot());
    self.savedText(`Draft downloaded ${moment().format('HH:mm')}`);
  };

  /** Puts a data file’s plan on the page; false if it can't be read. */
  function show(saved) {
    const before = self.ready() ? contentData() : null;
    try {
      fill(saved);
      fillSettings(saved.templateId, saved.settings);
    } catch (error) {
      console.error(error);
      if (before) {
        fill(before);
        fillSettings(self.templateId(), before.settings);
      }
      return false;
    }
    Object.entries(saved.details).forEach(([key, value]) => self.details[key] && self.details[key](value));
    applied = ''; // the user's own writing
    self.templateId(saved.templateId);
    self.chosenId(saved.templateId);
    self.pendingId(null);
    savedAs(snapshot());
    self.step(1);
    return true;
  }

  /** A data file from Save draft or Export. */
  self.openFile = async (file) => {
    if (!file) return;
    const saved = readDataFile(await file.text());
    if (saved && self.unsaved() && deps.confirm && !deps.confirm('Replace what you’ve written with this file?')) return;
    const opened = !!saved && !!findTemplate(saved.templateId) && show(saved);
    self.savedText(opened ? `Loaded ${file.name}` : 'That isn’t an IAP data file');
  };

  // The names of the files just exported, while the popup about them is open.
  self.exported = ko.observable(null);
  self.closeExported = () => self.exported(null);

  self.exporting = ko.observable(false);
  self.canExport = ko.pureComputed(() => self.ready() && !self.exporting());
  // Everything still to fill, top of the page first.
  self.problems = ko.pureComputed(() => {
    if (!self.ready()) return [];
    const details = self.missing();
    return [
      ...(details.length ? [{ step: 0, name: 'Event details', items: details }] : []),
      ...requiredMissing(contentData()).map(({ section, items }) => ({
        step: section + 1,
        name: SECTIONS[section].name,
        items,
      })),
    ];
  });
  self.exportTried = ko.observable(false);
  self.exportError = ko.pureComputed(() =>
    self.exportTried() && self.problems().length ? 'Cannot export yet. Missing required fields' : '',
  );
  /** Word, PDF and the data file. All three are built before any is saved. */
  self.export = async () => {
    if (!self.canExport()) return;
    const [first] = self.problems();
    self.exportTried(!!first);
    if (first) {
      self.step(first.step);
      return;
    }
    self.exporting(true);
    self.savedText('Exporting…');
    try {
      const plan = self.plan();
      const written = snapshot();
      const files = [
        ['docx', await buildDocx(await deps.loadShell(), plan)],
        ['pdf', await buildPdf(plan, await deps.loadPdfAssets())],
        ['iap.json', dataFileOf(plan)],
      ];
      const names = files.map(([extension, content]) => {
        const name = fileName(plan.details, extension);
        deps.download(name, content, extension);
        return name;
      });
      self.exported({ word: names[0], pdf: names[1], data: names[2] });
      savedAs(written);
      self.savedText('Exported Word, PDF and data file');
    } catch (error) {
      console.error(error);
      self.savedText('Couldn’t export the plan');
    }
    self.exporting(false);
  };
  self.print = () => deps.print();
}
