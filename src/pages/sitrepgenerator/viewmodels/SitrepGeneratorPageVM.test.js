import { describe, it, expect, vi } from 'vitest';
import { CONSIDER } from '../lib/consider.js';
import { SitrepGeneratorPageVM } from './SitrepGeneratorPageVM.js';

// Every value invented.
describe('SitrepGeneratorPageVM', () => {
  it('starts the event details from now and the HQ selected in Beacon', () => {
    const vm = new SitrepGeneratorPageVM({ hqName: 'Demo City', now: new Date('2026-10-15T09:30:00') });
    expect([vm.details.date(), vm.details.time(), vm.details.location()]).toEqual(['2026-10-15', '09:30', 'Demo City']);
    vm.details.eventNumber('EV-0001');
    vm.details.eventName('Demo Storm');
    expect(vm.subtitle()).toBe('SITREP 1 · EV-0001 · Demo Storm · Demo City');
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
    expect(vm.status()).toBe('4 to fill');
    vm.details.eventName('Severe Weather Event');
    vm.details.location('Demo City');
    vm.details.eventNumber('EV-0001');
    vm.hqs.add({ Id: 1, Name: 'Demo Unit' });
    expect(vm.status()).toBe('Done');
  });

  it('includes the HQ in focus, and learns from Beacon that it is a zone', async () => {
    const get = vi.fn(async () => ({ Id: 7, Name: 'Demo Zone', EntityTypeId: 2 }));
    const params = { host: 'h', userId: '1', hqIds: ['7'] };
    const vm = new SitrepGeneratorPageVM({ hqName: 'Demo Zone', params, client: { entities: { get } } });
    expect(vm.hqs.selected().map((hq) => hq.name)).toEqual(['Demo Zone']);
    await vm.setToken('t');
    await vm.setToken('t2');
    expect(get).toHaveBeenCalledTimes(1);
    expect(vm.hqs.selected()[0].isZone()).toBe(true);
  });

  it('has the report’s sections, which open once the event details are filled', () => {
    const vm = new SitrepGeneratorPageVM({ hqName: 'Demo City' });
    expect(vm.steps.map((s) => s.name)).toEqual([
      'Situation', 'Impact', 'Resources', 'Execution', 'Emerging Issues', 'Prognosis', 'Safety',
    ]);
    vm.steps[0].select();
    expect(vm.step()).toBe(0);
    vm.details.eventName('Severe Weather Event');
    vm.details.eventNumber('EV-0001');
    vm.hqs.add({ Id: 1, Name: 'Demo Unit' });
    vm.next();
    expect([vm.step(), vm.sectionName(), vm.stepText()]).toEqual([1, 'Situation', 'Step 2 of 8']);
    vm.steps[6].select();
    expect(vm.hasNext()).toBe(false);
    vm.back();
    expect(vm.sectionName()).toBe('Prognosis');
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
    const vm = new SitrepGeneratorPageVM({ hqName: 'Demo City', params, client, drawChart: () => 'data:,' });
    await vm.export();
    expect(vm.exportError()).toBe('Cannot export yet. Missing required fields');
    vm.details.eventName('Severe Weather Event');
    vm.details.eventNumber('EV-0001');
    vm.hqs.add({ Id: 1, Name: 'Demo Unit' });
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
