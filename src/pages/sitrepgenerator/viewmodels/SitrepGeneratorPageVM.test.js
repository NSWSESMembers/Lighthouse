// @vitest-environment jsdom
import { beforeEach, describe, it, expect, vi } from 'vitest';
import { CONSIDER } from '../lib/consider.js';
import { SitrepGeneratorPageVM } from './SitrepGeneratorPageVM.js';
import { createSitrepStore } from '../lib/sitrepStore.js';
import { memoryOpsLog } from '../lib/opsLogEntries.js';
import { lambdaForTests } from '../lib/lambdaForTests.js';

// Signed in as an invented member (the real ID comes out of Beacon's token).
vi.mock('../../tasking/utils/jwt.js', () => ({ decodeJwtSub: () => '40000002' }));
// Nothing reaches Beacon: entries are kept in memory.
vi.mock('../lib/opsLogEntries.js', async (original) => {
  const real = await original();
  return { ...real, beaconOpsLog: () => real.memoryOpsLog() };
});
// The files themselves are docx.test.js's business.
vi.mock('../lib/docx.js', () => ({ buildDocx: async () => new Uint8Array() }));
vi.mock('../lib/pdf.js', () => ({ buildPdf: async () => new Uint8Array() }));

// The index is the real Lambda handler, with its data in memory.
let lambda;
beforeEach(() => {
  lambda = lambdaForTests();
  vi.stubGlobal('fetch', lambda.fetchAs('40000002', 'prod'));
});
const sharedStore = () => createSitrepStore({ index: lambda.indexFor(), opsLog: memoryOpsLog() });

// Every value invented.
const create = async (vm) => {
  if (!vm.token()) vm.token('t'); // creating checks it out, which needs a sign-in
  vm.details.eventName('Severe Weather Event');
  vm.details.eventNumber('25/0001');
  await vm.chooseEventHq({ type: 'unit', id: '1', name: 'Demo Unit' });
  await vm.createEvent();
};

describe('SitrepGeneratorPageVM', () => {
  /** A created event, open in the editor. */
  const editing = async (store = sharedStore(), client = {}) => {
    const vm = new SitrepGeneratorPageVM({ store, params: { host: 'h', userId: '1' }, client });
    vm.token(`x.${btoa(JSON.stringify({ sub: '40000002' }))}.y`);
    await vm.newEvent();
    await create(vm);
    return vm;
  };

  it('goes to All Events and says why when the event it goes back to has gone', async () => {
    const store = sharedStore();
    const vm = await editing(store);
    await store.remove(vm.eventId());
    await vm.backToList();
    expect([vm.view(), vm.home.error()]).toEqual(['home', 'That event no longer exists.']);
  });

  it('drops another HQ’s events at once, and ignores a late list of SITREPs', async () => {
    const store = sharedStore();
    const vm = await editing(store);
    await vm.backToList();
    await vm.home.back();
    vm.home.hq.value({ type: 'unit', id: '1', name: 'Demo Unit' });
    await vi.waitFor(() => expect(vm.home.events()).toHaveLength(1));
    const [card] = vm.home.events();

    let answer;
    const real = store.issues;
    store.issues = vi.fn(() => new Promise((resolve) => { answer = () => resolve(real(card.id)); }));
    const late = card.view();
    store.issues = real;
    store.list = async () => Promise.reject(new Error('demo'));
    vm.home.hq.value({ type: 'unit', id: '2', name: 'Other Unit' });
    expect(vm.home.events()).toEqual([]);
    answer();
    await late;
    expect(vm.view()).toBe('home');
  });

  it('says why a delete failed, after listing again', async () => {
    const store = sharedStore();
    const vm = await editing(store);
    await vm.backToList();
    store.removeIssue = async () => Promise.reject(new Error('demo issue'));
    vm.home.cards()[0].remove();
    await vm.home.asking().confirm();
    expect([vm.view(), vm.home.error(), vm.home.cards().length]).toEqual(['issues', 'demo issue', 1]);
    await vm.home.back();
    store.remove = async () => Promise.reject(new Error('demo event'));
    vm.home.hq.value({ type: 'unit', id: '1', name: 'Demo Unit' });
    await vi.waitFor(() => expect(vm.home.events()).toHaveLength(1));
    vm.home.events()[0].remove();
    await vm.home.asking().confirm();
    expect([vm.home.error(), vm.home.events().length]).toEqual(['demo event', 1]);
  });

  it('doesn’t let a slow list replace a SITREP opened since', async () => {
    const store = sharedStore();
    const vm = await editing(store);
    await vm.backToList();
    const [card] = vm.home.cards();
    const real = store.issues;
    let answer;
    store.issues = (id) => new Promise((resolve) => { answer = () => resolve(real(id)); });
    const late = vm.home.reload();
    store.issues = real;
    await card.edit();
    await vi.waitFor(() => expect(vm.view()).toBe('editor'));
    answer();
    await late;
    expect(vm.view()).toBe('editor');
  });

  it('says a SITREP has gone rather than failing on it', async () => {
    const store = sharedStore();
    const vm = await editing(store);
    await vm.backToList();
    const [card] = vm.home.cards();
    const real = store.issues;
    store.issues = async (id) => (await real(id)).filter(() => false);
    await card.edit();
    expect(vm.home.error()).toBe('SITREP 1 no longer exists.');
  });

  it('waits for a cluster’s units before creating, and finds its Ops Log unit once', async () => {
    let release;
    const gate = new Promise((resolve) => { release = resolve; });
    const found = { Id: 5, Name: 'Demo - One', EntityTypeId: 1, HeadquartersStatusTypeId: 1 };
    const search = vi.fn(async () => {
      await gate;
      return { results: [found] };
    });
    const store = sharedStore();
    const save = vi.spyOn(store, 'create');
    const vm = new SitrepGeneratorPageVM({
      store,
      params: { host: 'h', userId: '1' },
      client: { entities: { search } },
      clusters: async () => ({ 'Demo-One': { clusterCode: 'DEM', clusterName: 'Demo Cluster' } }),
    });
    vm.token(`x.${btoa(JSON.stringify({ sub: '40000002' }))}.y`);
    await vm.loadClusters();
    await vm.newEvent();
    vm.details.eventName('Demo Storm');
    const chosen = vm.chooseEventHq({ type: 'cluster', id: 'DEM', name: 'Demo Cluster' });
    expect(vm.canCreate()).toBe(false);
    release();
    await chosen;
    expect(vm.canCreate()).toBe(true);
    await vm.createEvent();
    search.mockClear();
    vm.details.eventName('Demo Storm');
    await vm.save();
    await vm.save();
    expect([save.mock.calls[0][3].entityId, search.mock.calls.length]).toEqual(['5', 0]);
  });

  it('starts a new event from now and the first screen’s HQ', async () => {
    const params = { host: 'h', userId: '1', hqIds: ['7'] };
    const client = { entities: { get: async () => ({ Id: 7, Name: 'Demo City' }) } };
    const vm = new SitrepGeneratorPageVM({ params, client, now: new Date('2026-10-15T09:30:00') });
    await vm.setToken('t');
    await vm.newEvent();
    expect([vm.details.date(), vm.details.time(), vm.details.location()]).toEqual(['2026-10-15', '09:30', 'Demo City']);
    vm.details.eventNumber('25/0001');
    vm.details.eventName('Demo Storm');
    expect([vm.naming(), vm.view()]).toEqual([true, 'home']); // a popup over the list
    vm.view('editor');
    expect(vm.subtitle()).toBe('SITREP 1 · 25/0001 · Demo Storm · Demo City');
  });

  it('searches events from the Event Number box and fills in the name of the one chosen', async () => {
    vi.useFakeTimers();
    const search = vi.fn(async () => ({ results: [{ Id: 3, Identifier: '9/0001', Name: 'Demo Storm' }] }));
    const vm = new SitrepGeneratorPageVM({ params: { host: 'h', userId: '1' }, client: { events: { search } } });
    vm.setToken('t');
    vm.events.query('demo');
    await vi.advanceTimersByTimeAsync(300);
    expect(search).toHaveBeenCalledWith('demo', { host: 'h', userId: '1', token: 't' });
    vm.events.results()[0].choose();
    expect([vm.details.eventNumber(), vm.details.eventName()]).toEqual(['9/0001', 'Demo Storm']);
    vi.useRealTimers();
  });

  it('asks Beacon for a zone’s headquarters with the page’s token', async () => {
    const children = vi.fn(async () => [{ Id: 2, Name: 'Demo Unit' }]);
    const vm = new SitrepGeneratorPageVM({ params: { host: 'h', userId: '1' }, client: { entities: { children } } });
    vm.setToken('t');
    vm.hqs.add({ Id: 1, Name: 'Demo Zone', EntityTypeId: 2 });
    await vm.hqs.selected()[0].expand();
    expect(children).toHaveBeenCalledWith('1', { host: 'h', userId: '1', token: 't' });
    expect(vm.hqs.count()).toBe(2);
  });

  it('says what is still to fill until the fields and a headquarters are there', () => {
    const vm = new SitrepGeneratorPageVM();
    expect(vm.problem.eventName()).toBe("You need to fill in 'Event Name'.");
    expect(vm.hqProblem()).toBe('You need to add at least one headquarters.');
    expect(vm.status()).toBe('3 to fill');
    vm.details.eventName('Severe Weather Event');
    vm.details.location('Demo City');
    vm.details.eventNumber('25/0001');
    vm.hqs.add({ Id: 1, Name: 'Demo Unit' });
    expect(vm.status()).toBe('Done');
  });

  it('starts on the HQ in focus, and learns from Beacon that it is a zone', async () => {
    const get = vi.fn(async () => ({ Id: 7, Name: 'Demo Zone', EntityTypeId: 2 }));
    const params = { host: 'h', userId: '1', hqIds: ['7'] };
    const vm = new SitrepGeneratorPageVM({ hqName: 'Demo Zone', params, client: { entities: { get } } });
    await vm.setToken('t');
    await vm.setToken('t2');
    expect(get).toHaveBeenCalledTimes(1);
    expect(vm.home.hq.value()).toEqual({ type: 'zone', id: '7', name: 'Demo Zone' });
  });

  it('opens the report’s sections only once the event is created', async () => {
    const vm = new SitrepGeneratorPageVM();
    expect(vm.steps.map((s) => s.name)).toEqual([
      'Situation', 'Impact', 'Resources', 'Execution', 'Emerging Issues', 'Prognosis', 'Safety',
    ]);
    vm.details.eventName('Severe Weather Event');
    vm.details.eventNumber('25/0001');
    await vm.chooseEventHq({ type: 'unit', id: '1', name: 'Demo Unit' });
    vm.steps[0].select();
    expect(vm.step()).toBe(0);
    vm.token('t');
    await vm.createEvent();
    vm.next();
    expect([vm.step(), vm.sectionName(), vm.stepText()]).toEqual([1, 'Situation', 'Step 2 of 8']);
    vm.steps[6].select();
    expect(vm.hasNext()).toBe(false);
    vm.back();
    expect(vm.sectionName()).toBe('Prognosis');
  });

  it('locks the HQ once the event is created, and refuses its number twice', async () => {
    const vm = new SitrepGeneratorPageVM();
    await create(vm);
    await vm.chooseEventHq({ type: 'unit', id: '2', name: 'Other Unit' });
    expect(vm.details.location()).toBe('Demo Unit');
    await vm.newEvent();
    await create(vm);
    expect([vm.created(), vm.createError()]).toEqual([false, 'Demo Unit already has an event numbered 25/0001.']);
  });

  it('closes the New Event popup once the event is created', async () => {
    const vm = new SitrepGeneratorPageVM({ client: {} });
    await vm.newEvent();
    expect([vm.naming(), vm.view()]).toEqual([true, 'home']);
    await create(vm);
    expect([vm.naming(), vm.view(), vm.backText()]).toEqual([false, 'editor', '25/0001']);
    await vm.backToList();
    expect([vm.view(), vm.home.heading()]).toEqual(['issues', expect.stringContaining('Demo Unit - 25/0001')]);
  });

  it('creates events with no number, names them by the report and never shows the made-up one', async () => {
    const store = createSitrepStore({ index: lambdaForTests().indexFor() });
    const vm = await signedIn({ store });
    for (const eventName of ['Demo Flood', 'Demo Storm']) {
      await vm.backToList();
      await vm.newEvent();
      vm.details.eventName(eventName);
      await vm.chooseEventHq({ type: 'unit', id: '1', name: 'Demo Unit' });
      await vm.createEvent();
      expect([vm.createError(), vm.backText(), vm.details.eventNumber()]).toEqual(['', eventName, '']);
      expect(vm.record()).not.toContain('NONE-');
    }
    await vm.backToList();
    expect(vm.home.heading()).toBe('Demo Unit - Demo Storm');
    await vm.home.back();
    await vi.waitFor(() =>
      expect(vm.home.events().map((e) => (typeof e.title === 'function' ? e.title() : e.title))).toEqual([
        'Demo Unit - Demo Storm',
        'Demo Unit - Demo Flood',
        'Demo Unit - 25/0001',
      ]),
    );
  });

  const signedIn = async (extra) => {
    const vm = new SitrepGeneratorPageVM({ params: { host: 'h', userId: '1' }, client: {
      job: { search: async () => ({ results: [] }) },
      users: { search: async (id) => ({ results: [{ Username: id, Firstname: 'Demo', Lastname: `Member${id.slice(-1)}` }] }) },
    }, drawChart: () => '', ...extra });
    await vm.setToken('t');
    await vm.home.hq.value({ type: 'unit', id: '1', name: 'Demo Unit' });
    await create(vm);
    return vm;
  };

  it('asks before taking over another member’s SITREP, and stops whoever was taken over', async () => {
    const store = sharedStore();
    const vm = await signedIn({ store });
    await vm.backToList();
    const [event] = await store.list({ type: 'unit', id: '1' });
    const theirs = await lambda.indexFor('40000001').checkout(event.id, '1');
    await vm.home.reload();
    await vm.home.back();

    await vm.home.events()[0].view();
    await vi.waitFor(() => expect(vm.home.cards()[0].checkedOut()).toBe('Checked out by Demo Member1 (40000001)'));
    await vm.home.cards()[0].edit();
    expect(vm.view()).toBe('issues');
    expect(vm.home.asking().effect).toContain('Demo Member1 (40000001)');
    await vm.home.asking().confirm();
    expect(vm.view()).toBe('editor');
    await vi.waitFor(() => expect(vm.checkoutText()).toBe('Checked out to you: Demo Member2 (40000002)'));
    expect((await store.holds(event.id, '1', theirs)).held).toBe(false);

    // And the other way about: someone takes it from this page.
    await lambda.indexFor('40000001').checkout(event.id, '1');
    await vm.autoSave();
    expect(vm.lost()).toContain('Demo Member1 (40000001) has taken over');
    expect(vm.canSave()).toBe(false);
  });

  it('checks a SITREP out before loading it, and back in if it won’t open', async () => {
    const store = sharedStore();
    const vm = await signedIn({ store });
    await vm.backToList();
    const asked = [];
    const { checkout, load } = store;
    store.checkout = (...args) => (asked.push('checkout'), checkout(...args));
    store.load = (...args) => (asked.push('load'), load(...args));
    await vm.home.cards()[0].edit();
    expect([asked, vm.view()]).toEqual([['checkout', 'load'], 'editor']);

    await vm.backToList();
    store.load = async () => Promise.reject(new Error('demo'));
    await vm.home.cards()[0].edit();
    expect([vm.view(), vm.home.error(), vm.canSave()]).toEqual(['issues', 'demo', false]);
    const [event] = await store.list({ type: 'unit', id: '1' });
    expect(event.checkedOut).toEqual([]);
  });

  it('leaves the event number free if the new event can’t be checked out', async () => {
    const store = sharedStore();
    const { checkout } = store;
    store.checkout = async () => Promise.reject(new Error('demo'));
    const vm = await signedIn({ store });
    expect([vm.created(), vm.createError()]).toEqual([false, 'demo']);
    store.checkout = checkout;
    await vm.createEvent();
    expect([vm.created(), vm.createError()]).toEqual([true, '']);
  });

  it('won’t create an event whose number could hold more than a number or short label', async () => {
    const vm = new SitrepGeneratorPageVM();
    vm.details.eventName('Demo Storm');
    await vm.chooseEventHq({ type: 'unit', id: '1', name: 'Demo Unit' });
    vm.details.eventNumber('Sample Name, 0400 000 000');
    expect([vm.canCreate(), vm.problem.eventNumber()]).toEqual([false, expect.stringContaining('26/2627')]);
    vm.details.eventNumber('25/0412');
    expect([vm.canCreate(), vm.problem.eventNumber()]).toEqual([true, '']);
  });

  it('auto-saves a changed draft, but not a published SITREP', async () => {
    const store = sharedStore();
    const vm = await signedIn({ store });
    const [event] = await store.list({ type: 'unit', id: '1' });
    vm.view('editor');
    vm.details.preparedRole('Planning Officer');
    await vm.autoSave();
    expect([vm.unsaved(), vm.savedText().startsWith('Auto-saved')]).toEqual([false, true]);
    expect(await store.load(event.id, '1')).toContain('Planning Officer');

    vm.issueStatus('published');
    vm.details.preparedRole('Controller');
    await vm.autoSave();
    expect(vm.unsaved()).toBe(true);
  });

  it('pre-fills a cluster’s units, naming any Beacon doesn’t have', async () => {
    const units = { 'Demo-North': { clusterCode: 'DC', clusterName: 'Demo Cluster' }, Gone: { clusterCode: 'DC', clusterName: 'Demo Cluster' } };
    const search = async (query) => ({
      results: query === 'Demo' ? [{ Id: 4, Name: 'Demo - North', HeadquartersStatusTypeId: 1 }] : [],
    });
    const vm = new SitrepGeneratorPageVM({ clusters: async () => units, params: { host: 'h' }, client: { entities: { search } } });
    await vm.loadClusters();
    await vm.chooseEventHq({ type: 'cluster', id: 'DC', name: 'Demo Cluster' });
    expect(vm.hqs.selected().map((hq) => hq.name)).toEqual(['Demo - North']);
    expect(vm.hqs.error()).toBe('Couldn’t find these units in Beacon: Gone.');
  });

  it('keeps drafts and published SITREPs, and offers the next issue only after publishing', async () => {
    const download = vi.fn();
    const loadShell = vi.fn(async () => new ArrayBuffer(0));
    loadShell.mockRejectedValueOnce(new Error('no template'));
    const vm = new SitrepGeneratorPageVM({
      download,
      drawChart: () => 'data:,',
      loadShell,
      loadPdfAssets: async () => ({}),
      client: { job: { search: async () => ({ results: [] }) } },
      params: { host: 'h', userId: '1' },
    });
    await vm.home.hq.value({ type: 'unit', id: '1', name: 'Demo Unit' });
    await create(vm);
    await vm.home.back();
    let [card] = vm.home.events();
    expect([card.issuedText, card.hasDraft, card.canNext]).toEqual(['SITREPs Issued: 0', true, false]);
    expect(card.nextHint).toBe('SITREP 1 is still a draft. Publish it first.');

    // Publish publishes, but not when the files can't be built.
    await card.view();
    await vm.home.cards()[0].edit();
    await vi.waitFor(() => expect(vm.view()).toBe('editor'));
    vm.sections.flatMap((s) => s.blocks).forEach((b) => b.html('<p>Demo.</p>'));
    await vm.setToken('t');
    await vi.waitFor(() => expect(vm.statImages()).toHaveLength(2));
    await vm.publish();
    expect(vm.savedText()).toBe('Couldn’t publish the SITREP: no template');
    await vm.home.reload();
    await vm.home.back();
    expect(vm.home.events()[0].issuedText).toBe('SITREPs Issued: 0');
    await vm.home.events()[0].view();
    await vm.home.cards()[0].edit();
    await vi.waitFor(() => expect(vm.view()).toBe('editor'));
    vm.sections.flatMap((s) => s.blocks).forEach((b) => b.html('<p>Demo.</p>'));
    await vi.waitFor(() => expect(vm.statImages()).toHaveLength(2));
    await vm.publish();
    expect(download).toHaveBeenCalledTimes(2);
    await vm.home.back();
    [card] = vm.home.events();
    expect([card.issuedText, card.hasDraft, card.canNext]).toEqual(['SITREPs Issued: 1', false, true]);

    card.next();
    // Saving is over once the page is no longer busy.
    await vi.waitFor(() => expect([vm.details.sitrepNumber(), vm.busy()]).toEqual(['2', '']));
    await vm.save();
    await card.view();
    expect(vm.home.heading()).toMatch(/^Demo Unit - 25\/0001 - ./); // with the event's name
    expect(vm.subtitle()).toBe(vm.home.heading());
    expect(vm.home.cards().map((r) => [r.title, r.badge])).toEqual([['SITREP 2', 'Draft'], ['SITREP 1', 'Published']]);
    vm.home.filters[2].select();
    expect(vm.home.cards().map((r) => r.title)).toEqual(['SITREP 1']);

    vm.home.filters[0].select();
    vm.home.cards()[0].remove();
    await vm.home.asking().confirm();
    expect(vm.home.cards().map((r) => r.title)).toEqual(['SITREP 1']);
    vm.home.cards()[0].remove();
    expect(vm.home.asking().effect).toContain('only SITREP');
    vm.home.asking().cancel();

    await vm.home.back();
    vm.home.events()[0].remove();
    await vm.home.asking().confirm();
    expect(vm.home.events()).toEqual([]);
  });

  it('asks for the starred fields only', () => {
    const vm = new SitrepGeneratorPageVM();
    const titles = (required) =>
      vm.sections.flatMap((s) => s.blocks).filter((b) => b.required === required).map((b) => b.title);
    expect(titles(true)).toEqual([
      'Current Situation', 'Statistics', 'SES Resources', 'Execution', 'Emerging Issues', 'Prognosis', 'Safety Points',
    ]);
    expect(titles(false)).toEqual([
      'Current Warnings', 'Key Points', 'Significant Incidents', 
      'Supporting Agency resource info / other misc resourcing info', 'Weather Forecast',
    ]);

    const [situation, warnings] = vm.sections[0].blocks;
    expect(situation.problem()).toBe("You need to fill in 'Current Situation'.");
    expect(warnings.problem()).toBe('');
    expect(vm.steps[0].status()).toBe('1 to fill');
    situation.html('<p><br></p>');
    expect(situation.problem()).not.toBe('');
    situation.html('<p>Demo.</p>');
    expect(vm.steps[0].status()).toBe('Done');
  });

  it('says why it will not export, only until the fields are filled', async () => {
    const client = { job: { search: async () => ({ results: [] }) } };
    const params = { host: 'h', userId: '1' };
    const vm = new SitrepGeneratorPageVM({ params, client, drawChart: () => 'data:,' });
    await vm.publish();
    expect(vm.exportError()).toBe('Cannot publish yet. Missing required fields');
    await create(vm);
    vm.sections.flatMap((s) => s.blocks).forEach((b) => b.html('<p>Demo.</p>'));
    await vm.setToken('t');
    await vi.waitFor(() => expect(vm.statImages()).toHaveLength(2));
    expect(vm.exportError()).toBe('');
  });

  it('ticks an optional field as it is written, and adds blocks of the user’s own', () => {
    const vm = new SitrepGeneratorPageVM();
    const impact = vm.sections[1];
    expect(impact.blocks.map((b) => b.title)).toEqual(['Statistics', 'Key Points', 'Significant Incidents']);
    const points = impact.blocks[1];
    expect(points.include()).toBe(false);
    points.html('<p>Demo.</p>');
    expect(points.include()).toBe(true);
    points.include(false);
    expect(vm.report().sections[1].blocks[1].include).toBe(false);

    impact.addBlock();
    const [own] = impact.added();
    own.heading('Demo heading');
    own.html('<p>Demo own.</p>');
    expect(impact.groups()).toHaveLength(4);
    expect(vm.report().sections[1].blocks[3]).toMatchObject({ title: 'Demo heading', custom: true, include: true });
    expect(vm.unsaved()).toBe(true);
    own.remove();
    expect(impact.added()).toEqual([]);
  });

  it('charts the included headquarters’ incidents over the period, and again when either changes', async () => {
    const jobs = [
      { Id: 1, JobReceived: '2026-10-15T01:00:00', JobStatusType: { Name: 'Tasked' } },
      { Id: 2, JobReceived: '2026-10-15T02:00:00', JobStatusType: { Name: 'Finalised' } },
    ];
    const search = vi.fn(async () => ({ results: jobs }));
    const drawChart = vi.fn((title, data) => `${title}:${data.total}`);
    const vm = new SitrepGeneratorPageVM({
      params: { host: 'h', userId: '1' },
      client: { job: { search } },
      now: new Date('2026-10-15T09:30:00'),
      drawChart,
    });
    expect(vm.charts.filter((c) => c.ticked()).map((c) => c.key)).toEqual(['status', 'type']);
    vm.charts.forEach((c) => c.ticked(false));
    vm.hqs.add({ Id: 1, Name: 'Demo Unit' });
    await vm.setToken('t');
    expect(search).not.toHaveBeenCalled(); // nothing ticked
    expect(vm.statsProblem()).toBe('You need to tick at least one chart.');

    vm.charts[0].ticked(true);
    await vi.waitFor(() => expect(vm.statImages()).toEqual([{ title: 'Incident Status', src: 'Incident Status:2' }]));
    const [scope, start, end] = search.mock.calls[0];
    expect([scope, end - start]).toEqual([{ Id: '1' }, 24 * 3600 * 1000]);
    expect(vm.statsProblem()).toBe('');

    vm.hqs.add({ Id: 2, Name: 'Other Unit' });
    await vi.waitFor(() => expect(search).toHaveBeenCalledTimes(2));
    expect(search.mock.calls[1][0]).toEqual([{ Id: '1' }, { Id: '2' }]);

    vm.details.statsFrom('2026-10-16T00:00');
    expect(vm.statsProblem()).toBe('Set the reporting period in Event details.');
    expect(vm.periodOrder()).toBe('The From time must be before the To time.');
    vm.details.statsFrom('2026-10-14T09:30');
    vm.details.statsTo('2026-10-15T09:30');
    expect(vm.report().sections[1].blocks[0].html).toBe(
      '<p>Reporting period: 0930hrs, 14/10/2026 to 0930hrs, 15/10/2026</p>',
    );
    vm.details.statsTo('2026-10-13T09:30');
    expect(vm.statImages()).toEqual([]);
  });

  it('has guidance for every mandatory field but the charts', () => {
    const blocks = new SitrepGeneratorPageVM().sections.flatMap((s) => s.blocks);
    const without = blocks.filter((b) => b.required && !b.consider.length).map((b) => b.title);
    expect(without).toEqual(['Statistics']);
    // A renamed field would silently lose its guidance.
    const titles = blocks.map((b) => b.title);
    expect(Object.keys(CONSIDER).filter((title) => !titles.includes(title))).toEqual([]);
  });
});
