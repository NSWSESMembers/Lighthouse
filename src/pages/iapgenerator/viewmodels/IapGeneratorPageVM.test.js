// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { describe, it, expect, vi } from 'vitest';
import JSZip from 'jszip';
import { PDF_FONT_FILES, pdfDefinition } from '../lib/pdf.js';
import { buildDocx } from '../lib/docx.js';
import { IapGeneratorPageVM } from './IapGeneratorPageVM.js';


// Every value invented.
function started(deps = {}, templateId = 'storm') {
  const vm = new IapGeneratorPageVM({ now: new Date('2026-10-15T09:30:00'), ...deps });
  vm.details.location('Demo City');
  vm.details.number('EV-0001');
  const card = templateId === 'blank' ? vm.blankCard : vm.templateCards.find((c) => c.id === templateId);
  card.choose();
  vm.details.type('Severe Weather');
  vm.start();
  return vm;
}

/** Fills what a Storm plan starts without, so it can be exported. */
function complete(vm) {
  const situation = vm.sections[0].blocks()[0];
  if (!situation.html()) situation.html('Demo storm damage.');
  const [control, , comms] = vm.sections[4].blocks();
  control.personnel()[0].name('Sam Example');
  comms.radio()[0].area('HQ');
  comms.radio()[0].channel('SES 1');
  comms.contacts()[0].phone('0000 000 000');
  return vm;
}

const font = (file) =>
  readFileSync(`node_modules/@fontsource/${file.split('-')[0]}/files/${file}`).toString('base64');
const exportDeps = {
  loadShell: async () => readFileSync('static/templates/iap/storm.docx'),
  loadPdfAssets: async () => ({
    logo: `data:image/jpeg;base64,${readFileSync('static/templates/iap/ses-logo.jpeg').toString('base64')}`,
    fonts: Object.fromEntries(PDF_FONT_FILES.map((file) => [file, font(file)])),
  }),
};

describe('IapGeneratorPageVM', () => {
  it('will not start until every detail and a template are chosen', () => {
    const vm = new IapGeneratorPageVM({ now: new Date('2026-10-15T09:30:00') });
    expect(vm.details.date()).toBe('2026-10-15');
    expect(vm.details.time()).toBe('09:30');
    vm.start();
    expect(vm.step()).toBe(0);
    expect(vm.errorText()).toBe(
      'Still to fill: Event Location / Headquarters, Event number, Event type. Choose a template or Blank SMEACS.',
    );
  });

  it('fills the plan from the Storm template', () => {
    const vm = started();
    expect(vm.step()).toBe(1);
    const [situation, mission, execution] = vm.sections;
    expect(situation.blocks().map((b) => b.include())).toEqual([true, false, false, false]);
    expect(mission.blocks()[0].locked).toBe(true);
    expect(execution.blocks()[0].isPriorities).toBe(true);
    expect(vm.objectives()).toHaveLength(2);
    // Current Situation is left for the user to write.
    expect(vm.sections[0].blocks()[0].html()).toBe('');
  });

  it('lists key personnel under Control, with the phone optional', () => {
    const vm = started();
    const control = vm.sections[4].blocks()[0];
    expect(control.personnel.data()).toEqual([{ role: 'Incident Controller', name: '', phone: '' }]);
    expect(vm.previewHtml()).not.toContain('Key IMT Personnel');
    control.personnel()[0].role('Operations Officer');
    control.personnel()[0].name('Alex Demo');
    expect(vm.previewHtml()).toContain('<p><b>Key IMT Personnel:</b></p><ul><li>Operations Officer - Alex Demo</li></ul>');
  });

  it('fills the Incident Controller’s name from Event details until another is typed', () => {
    const vm = new IapGeneratorPageVM();
    vm.details.icName('Sam Example');
    vm.templateCards[0].choose();
    const person = () => vm.sections[4].blocks()[0].personnel()[0];
    expect(person().name()).toBe('Sam Example');
    vm.details.icName('Alex Demo');
    expect(person().name()).toBe('Alex Demo');
    // Filling it isn't an edit: switching template doesn't ask.
    vm.blankCard.choose();
    expect(vm.pendingId()).toBeNull();
    person().name('Jo Sample');
    vm.details.icName('Sam Example');
    expect(person().name()).toBe('Jo Sample');
  });

  it('offers Storm + Flood, starting as a copy of Storm, and saves which one was used', async () => {
    const download = vi.fn();
    const vm = new IapGeneratorPageVM({ download });
    expect(vm.templateCards.map((c) => c.name)).toEqual(['Storm', 'Storm + Flood']);
    vm.templateCards[1].choose();
    expect(vm.templateName()).toBe('Template: Storm + Flood (Local)');
    expect(vm.sections[0].blocks()[0].generator).toBe('situation');
    expect(vm.objectives().map((o) => o.name())).toEqual([
      'Management of Local Flood Rescue Response',
      'Ensure the safety of the community',
      'Liaise with Key Stakeholders and the Community',
    ]);
    vm.save();

    const again = new IapGeneratorPageVM();
    await again.openFile({ name: 'a.iap.json', text: async () => download.mock.calls[0][1] });
    expect(again.templateName()).toBe('Template: Storm + Flood (Local)');
  });

  it('has flood settings on Storm + Flood only, and saves them', async () => {
    const download = vi.fn();
    const vm = new IapGeneratorPageVM({ download });
    vm.templateCards[0].choose();
    expect(vm.settings()).toHaveLength(0);
    vm.templateCards[1].choose();
    const [control, hq, frao] = vm.settings();
    expect([control.value(), frao.value()]).toEqual(['This HQ', 'No']);
    expect(hq.shown()).toBe(false);
    control.value('Another HQ');
    expect(hq.shown()).toBe(true);
    hq.value('Demo Zone');
    frao.value('Yes');
    vm.save();

    const again = new IapGeneratorPageVM();
    await again.openFile({ name: 'a.iap.json', text: async () => download.mock.calls[0][1] });
    expect(again.settings().map((s) => s.value())).toEqual(['Another HQ', 'Demo Zone', 'Yes']);
  });

  it('searches Beacon for the Controlling HQ, and takes the one picked', async () => {
    vi.useFakeTimers();
    try {
      const search = vi.fn(async () => ({
        results: [
          { Name: 'Demo Zone', HeadquartersStatusTypeId: 1 },
          { Name: 'Demo Cluster' },
        ],
      }));
      const vm = new IapGeneratorPageVM({ client: { entities: { search } }, params: { host: 'h', userId: 'u' } });
      vm.templateCards[1].choose();
      const { hq, value } = vm.settings()[1];
      hq.query('Demo Z');
      await vi.advanceTimersByTimeAsync(300);
      expect(search.mock.calls[0][0]).toBe('Demo%20Z');
      expect(hq.results().map((r) => r.name)).toEqual(['Demo Zone']);
      hq.results()[0].choose();
      expect(value()).toBe('Demo Zone');
      expect(hq.results()).toHaveLength(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it('writes the flood rescue wording from the settings', async () => {
    const download = vi.fn();
    const vm = new IapGeneratorPageVM({ download });
    vm.details.location('Demo City');
    vm.templateCards[1].choose();
    const [control, command] = vm.sections[4].blocks();
    expect([control.regenerates(), command.regenerates()]).toEqual([true, true]);
    const [where, hq, frao] = vm.settings();
    expect(control.html()).toContain('Storm Operations');
    expect(control.html()).toContain('<b>Flood Rescue</b>');
    expect(control.html()).toContain('All flood rescue incidents are under the control of NSW Police');
    expect(control.html()).not.toContain('non-rescue');
    expect(vm.previewHtml()).toContain('The Demo City Unit Incident Controller remains in control');
    expect(command.html()).not.toContain('Flood Rescue');
    expect(command.html()).toContain('support agency personnel');

    frao.value('Yes');
    expect(control.html()).toContain('control of the {hq} Incident Controller');

    where.value('Another HQ');
    hq.value('Demo <Zone>');
    expect(control.html()).not.toContain('two Incident Controllers');
    expect(control.html()).toContain('the Demo &lt;Zone&gt; Incident Controller');
    expect(control.html()).toContain('Storm Operations');
    expect(command.html()).toContain('Demo &lt;Zone&gt; Flood Rescue Cell/IMT');
    frao.value('No');
    expect(control.html()).toContain('control of NSW Police');
    expect(command.html()).toContain('Flood Rescue Cell/IMT');
    expect(vm.previewHtml()).toContain('Flood Rescue Cell/IMT');
    const preview = vm.previewHtml();
    expect(preview.indexOf('Flood Rescue Cell/IMT')).toBeLessThan(preview.indexOf('All support agency personnel'));
    expect(preview.match(/All support agency personnel/g)).toHaveLength(1);

    const comms = vm.sections[4].blocks().find((b) => b.isComms);
    const channels = () => comms.radio.data().map((r) => r.area);
    const contacts = () => comms.contacts.data().map((c) => c.name);
    expect(channels()).toEqual(['Demo <Zone> Flood Rescue Radio', '']);
    expect(contacts()).toEqual([
      'Demo <Zone> Flood Rescue Cell Urgent',
      'Demo <Zone> Flood Rescue Cell Non-Urgent',
      'Demo City ICC',
    ]);
    hq.value('Demo Unit');
    expect(contacts()[0]).toBe('Demo Unit Flood Rescue Cell Urgent');
    // Back to this HQ: blank rows go, one with a number stays.
    comms.contacts()[0].phone('0000 000 000');
    where.value('This HQ');
    expect(channels()).toEqual(['']);
    expect(contacts()).toEqual(['Demo Unit Flood Rescue Cell Urgent', 'Demo City ICC']);
    where.value('Another HQ');
    expect(contacts()).toHaveLength(3);

    // Only the settings' part is rewritten, so other edits stay.
    control.html(control.html().replace('all NSW SES storm operations', 'all storm work'));
    command.html(command.html() + '<p>My own line.</p>');
    where.value('Another HQ');
    frao.value('Yes');
    expect(control.html()).toContain('all storm work');
    expect(control.html().match(/<b>Flood Rescue<\/b>/g)).toHaveLength(1);
    expect(command.html()).toContain('My own line.');
    expect(command.html().match(/Flood Rescue Cell/g)).toHaveLength(1);
    vm.save();
    const again = new IapGeneratorPageVM();
    await again.openFile({ name: 'a.iap.json', text: async () => download.mock.calls.at(-1)[1] });
    expect(again.plan().sections).toEqual(vm.plan().sections);
  });

  it('names the default contact for the Event location until it is renamed', () => {
    const vm = new IapGeneratorPageVM({ hqName: 'Demo City' });
    vm.templateCards[0].choose();
    const contact = () => vm.sections[4].blocks().find((b) => b.isComms).contacts()[0];
    expect(contact().name()).toBe('Demo City ICC');
    vm.details.location('Demo Town');
    expect(contact().name()).toBe('Demo Town ICC');
    // Following the location isn't an edit: switching template doesn't ask.
    vm.blankCard.choose();
    expect(vm.pendingId()).toBeNull();
    contact().name('Duty Officer');
    vm.details.location('Demo City');
    expect(contact().name()).toBe('Duty Officer');
  });

  it('widens the mission to floods when this HQ runs a declared FRAO, unless it has been edited', () => {
    const vm = new IapGeneratorPageVM({ hqName: 'Demo City' });
    vm.templateCards[1].choose();
    const [mission] = vm.sections[1].blocks();
    const [where, , frao] = vm.settings();
    frao.value('Yes');
    expect(vm.previewHtml()).toContain(
      'control storm and flood response operations within the NSW SES Demo City Unit Area of Operations',
    );
    where.value('Another HQ');
    expect(mission.html()).toContain('storm response and recovery operations');
    mission.html('My own mission');
    where.value('This HQ');
    expect(mission.html()).toBe('My own mission');
  });

  it('adds the generic links under the current warnings, and saves the tick', async () => {
    const download = vi.fn();
    const vm = new IapGeneratorPageVM({ download });
    vm.templateCards[0].choose();
    const warnings = vm.sections[0].blocks().find((b) => b.title() === 'Current Warnings');
    expect(vm.previewHtml()).not.toContain('hazardwatch');
    warnings.html('Flood Watch current.');
    warnings.genericLinks(true);
    expect(warnings.include()).toBe(true);
    expect(vm.previewHtml()).toContain('Flood Watch current.');
    expect(vm.previewHtml()).toContain('href="https://www.hazardwatch.gov.au/"');
    vm.save();

    const again = new IapGeneratorPageVM();
    await again.openFile({ name: 'a.iap.json', text: async () => download.mock.calls[0][1] });
    expect(again.plan().sections).toEqual(vm.plan().sections);
  });

  it('says what to fill in under each mandatory field, until it is filled or the row removed', () => {
    const vm = started();
    const [control, , comms] = vm.sections[4].blocks();
    const person = control.personnel()[0];
    expect(person.problem()).toBe("You need to fill in 'Name'.");
    person.role('');
    expect(person.problem()).toBe("You need to fill in 'Role', 'Name'.");
    person.role('Duty Officer');
    person.name('Alex Demo');
    expect(person.problem()).toBe('');
    expect(vm.previewHtml()).toContain('Duty Officer - Alex Demo');
    expect(comms.radio()[0].problem()).toBe("You need to fill in 'Division / Sector / HQ', 'Radio channel'.");
    expect(comms.contacts()[0].problem()).toBe("You need to fill in 'Phone or Email'.");
    control.personnel.add();
    expect(vm.problems().flatMap((p) => p.items)).toContain('a role and name for Key IMT Personnel');

    control.html('');
    control.personnel().forEach((row) => row.remove());
    control.personnel().forEach((row) => row.remove());
    control.include(true);
    expect(control.problem()).toBe("You need to fill in 'Control'.");

    vm.details.number('');
    expect(vm.detailProblem.number()).toBe("You need to fill in 'Event number'.");
    const objective = vm.objectives()[0];
    objective.name('');
    expect(objective.problem()).toBe("You need to fill in 'Objective name'.");
  });

  it('will not export until every section is filled, and goes to the first that isn’t', async () => {
    const download = vi.fn();
    const vm = started({ download, ...exportDeps });
    vm.sections[0].blocks()[0].html('Demo storm damage.');
    await vm.export();
    expect(download).not.toHaveBeenCalled();
    expect(vm.step()).toBe(5);
    expect(vm.exportError()).toBe('Cannot export yet. Missing required fields');
    vm.details.number('');
    await vm.export();
    expect(vm.step()).toBe(0);
    vm.details.number('EV-0001');
    complete(vm);
    expect(vm.exportError()).toBe('');
    await vm.export();
    expect(download).toHaveBeenCalledTimes(3);
  });

  it('will not go past Event details until the Controlling HQ is chosen', () => {
    const vm = started({}, 'storm-flood');
    vm.step(0);
    vm.settings()[0].value('Another HQ');
    expect(vm.hqProblem()).toBe("You need to fill in 'Controlling HQ'.");
    vm.start();
    vm.steps[0].select();
    expect(vm.step()).toBe(0);
    vm.settings()[1].value('Demo Zone');
    vm.start();
    expect(vm.step()).toBe(1);
  });

  it('requires the current situation and an objective, and offers the objective presets', () => {
    const vm = started();
    vm.sections[0].blocks()[0].html('Demo storm damage.');
    const situation = vm.sections[0].blocks()[0];
    expect(situation.locked).toBe(true);
    expect(vm.sections[3].blocks().find((b) => b.locations).locations()).toEqual([]);
    vm.objectives().forEach((o) => o.remove());
    vm.objectives().forEach((o) => o.remove());
    expect(vm.objectivesProblem()).toBe('You need to add at least one objective.');
    expect(vm.problems()[0]).toMatchObject({ name: 'Execution', items: ['at least one objective'] });
    const [flood] = vm.presets;
    flood.add();
    expect(vm.objectives()[0].name()).toBe('Management of Local Flood Rescue Response');
    expect(vm.objectivesProblem()).toBe('');
  });

  it('adds no Unit or Zone to a cluster’s name', () => {
    const vm = started();
    vm.details.location('Demo Zone Cluster');
    expect(vm.previewHtml()).toContain('The Demo Cluster Incident Controller');
  });

  it('inserts a link for each warning ticked in the Current Warnings generator', async () => {
    const xml = `<rss><channel><item><title>26/14:57 EDT Minor Flood Warning for the Demo River</title>
      <link>http://reg.bom.gov.au/demo.shtml</link></item></channel></rss>`;
    const vm = started({
      sendMessage: async () => ({
        features: [
          {
            properties: {
              'hw_AustralianWarningSystem:WarningLevel': 'Advice',
              hw_title: 'Demo Town flooding',
              hw_id: 'https://hazardwatch.gov.au/alert/1',
            },
          },
        ],
      }),
      requestPermission: async () => true,
      fetchImpl: async () => ({ ok: true, text: async () => xml }),
    });
    const block = vm.sections[0].blocks().find((b) => b.title() === 'Current Warnings');
    vm.openGenerator(block);
    const window_ = vm.warnings();
    await Promise.all(window_.sources.map((s) => s.fetch()));
    expect(window_.count()).toBe(0);
    window_.sources.forEach((s) => s.items()[0].selected(true));
    window_.insert();
    expect(vm.warnings()).toBeNull();
    expect(block.include()).toBe(true);
    expect(block.html()).toContain('>Advice: Demo Town flooding</a>');
    expect(block.html()).toContain('href="https://reg.bom.gov.au/demo.shtml"');
    expect(block.html()).toContain('>Minor Flood Warning for the Demo River</a>');

    expect(block.html()).toMatch(
      /^<p><b>HazardsNearMe<\/b><\/p><ul><li>.*<\/ul><p><b>Bureau of Meteorology<\/b><\/p><ul><li>/,
    );

    // The links are still links in the Word and PDF copies.
    const zip = await JSZip.loadAsync(await buildDocx(await exportDeps.loadShell(), vm.plan()));
    expect(await zip.file('word/_rels/document.xml.rels').async('string')).toContain(
      'Target="https://reg.bom.gov.au/demo.shtml" TargetMode="External"',
    );
    expect(await zip.file('word/document.xml').async('string')).toContain('<w:hyperlink r:id="rIdLink1">');
    expect(JSON.stringify(pdfDefinition(vm.plan(), 'logo').content)).toContain('"link":"https://reg.bom.gov.au/demo.shtml"');

    // The same warnings are not added twice.
    const before = block.html();
    vm.openGenerator(block);
    await vm.warnings().sources[1].fetch();
    vm.warnings().sources[1].items()[0].selected(true);
    vm.warnings().insert();
    expect(block.html()).toBe(before);
  });

  it('says so when the Bureau’s feed isn’t allowed', async () => {
    const vm = started({ requestPermission: async () => false });
    vm.openGenerator(vm.sections[0].blocks().find((b) => b.title() === 'Current Warnings'));
    const [, bom] = vm.warnings().sources;
    await bom.fetch();
    expect(bom.error()).toContain('Reload Lighthouse');
  });

  it('includes added blocks and welfare locations, and leaves unticked blocks out', () => {
    const vm = started();
    const [situation, , , admin] = vm.sections;
    situation.addBlock();
    const added = situation.blocks().at(-1);
    added.title('Road closures');
    expect(added.custom).toBe(true);
    const welfare = admin.blocks().find((b) => b.locations);
    welfare.locations.add();
    welfare.locations()[0].name('Demo Hall');
    welfare.locations()[0].hours('0600-2200');
    const html = vm.previewHtml();
    expect(html).toContain('Road closures');
    expect(html).toContain('<p>Welfare Locations (on SES Account):</p><ul><li>Demo Hall - 0600-2200</li></ul>');
    expect(html).not.toContain('Current Weather');
    added.remove();
    expect(vm.previewHtml()).not.toContain('Road closures');
  });

  it('ticks Include when a block is written in, and unticks it when emptied', () => {
    const weather = started().sections[0].blocks()[1];
    weather.html('Heavy rain');
    expect(weather.include()).toBe(true);
    weather.html('');
    expect(weather.include()).toBe(false);
  });

  it('prefills the event location with the HQ selected in Beacon', () => {
    expect(new IapGeneratorPageVM({ hqName: 'Demo City' }).details.location()).toBe('Demo City');
    expect(new IapGeneratorPageVM({ hqName: null }).details.location()).toBe('');
  });

  it('keeps the preview closed until asked for', () => {
    const vm = new IapGeneratorPageVM();
    expect(vm.previewClosed()).toBe(true);
    vm.halfPreview();
    vm.fullPreview();
    expect(vm.previewFull()).toBe(true);
    vm.closePreview();
    expect(vm.previewClosed()).toBe(true);
  });

  it('needs a phone or an email for a contact', () => {
    const vm = started();
    const comms = vm.sections[4].blocks().find((b) => b.isComms);
    const contact = comms.contacts()[0];
    expect(contact.name()).toBe(`${vm.details.location()} ICC`.trim());
    expect(contact.problem()).toBe("You need to fill in 'Phone or Email'.");
    contact.email('ic@example.com');
    expect(contact.problem()).toBe('');
  });

  it('asks before a new template replaces edits', () => {
    const vm = started();
    vm.sections[0].blocks()[0].html('Edited');
    vm.blankCard.choose();
    expect(vm.pendingId()).toBe('blank');
    vm.keepChanges();
    expect(vm.templateId()).toBe('storm');
    vm.blankCard.choose();
    vm.replaceChanges();
    expect(vm.templateId()).toBe('blank');
    expect(vm.objectives()).toHaveLength(0);
  });

  it('saves a draft as a data file, keeping nothing in the browser', async () => {
    const download = vi.fn();
    const setItem = vi.spyOn(Storage.prototype, 'setItem');
    const vm = started({ download });
    vm.sections[0].blocks()[0].html('<b>Trees down</b>');
    expect(vm.unsaved()).toBe(true);
    vm.save();
    expect(vm.unsaved()).toBe(false);
    const [name, text] = download.mock.calls[0];
    expect(name).toBe('IAP EV-0001 Issue 1 2026-10-15.iap.json');
    expect(setItem).not.toHaveBeenCalled();

    const again = new IapGeneratorPageVM();
    await again.openFile({ name, text: async () => text });
    expect(again.details.number()).toBe('EV-0001');
    expect(again.sections[0].blocks()[0].html()).toBe('<b>Trees down</b>');
    setItem.mockRestore();
  });

  it('exports a PDF and a data file that opens again', async () => {
    const download = vi.fn();
    const vm = started({ download, ...exportDeps });
    vm.sections[0].blocks()[0].html('<b>Trees</b> down<ul><li>one<ul><li>two</li></ul></li></ul>');
    complete(vm);
    await vm.export();
    expect(vm.unsaved()).toBe(false);
    expect(vm.exported()).toMatchObject({ data: 'IAP EV-0001 Issue 1 2026-10-15.iap.json' });
    vm.closeExported();
    expect(vm.exported()).toBeNull();
    expect(download.mock.calls.map(([name]) => name)).toEqual([
      'IAP EV-0001 Issue 1 2026-10-15.docx',
      'IAP EV-0001 Issue 1 2026-10-15.pdf',
      'IAP EV-0001 Issue 1 2026-10-15.iap.json',
    ]);
    const [, pdf] = download.mock.calls[1];
    expect(String.fromCharCode(...pdf.slice(0, 5))).toBe('%PDF-');

    const text = download.mock.calls[2][1];
    const again = new IapGeneratorPageVM();
    await again.openFile({ name: 'plan.iap.json', text: async () => text });
    expect(again.savedText()).toBe('Loaded plan.iap.json');
    expect(again.plan()).toEqual(vm.plan());
    expect(again.sections[0].blocks()[0].generator).toBe('situation');
  });

  it('refuses a file that isn’t a plan and keeps what is there', async () => {
    const vm = started();
    const before = vm.plan();
    for (const text of ['nope', '{}', '{"app":"lighthouse-iap","version":1,"details":{},"sections":[1,2,3,4,5,6]}']) {
      await vm.openFile({ name: 'x.json', text: async () => text });
      expect(vm.savedText()).toBe('That isn’t an IAP data file');
    }
    expect(vm.plan()).toEqual(before);
  });

  it('fills the Word template and keeps its header, footer and styles', async () => {
    const download = vi.fn();
    const vm = started({ download, ...exportDeps });
    vm.details.icName('Sam Example');
    vm.sections[0].blocks()[0].html('<ol><li><b>Trees</b> &amp; wires down</li></ol>');
    complete(vm);
    await vm.export();
    const [name, content] = download.mock.calls[0];
    expect(name).toBe('IAP EV-0001 Issue 1 2026-10-15.docx');

    const zip = await JSZip.loadAsync(content);
    const part = (path) => zip.file(path).async('string');
    const xmlText = async (path) => {
      const xml = new DOMParser().parseFromString(await part(path), 'application/xml');
      expect(xml.querySelector('parsererror')).toBeNull();
      return xml.documentElement.textContent;
    };
    const body = await xmlText('word/document.xml');
    ['EV-0001', 'Demo City', 'Trees', ' & wires down', 'Sam Example', 'authorisation'].forEach((text) =>
      expect(body).toContain(text),
    );
    expect(body).not.toContain('{{');
    expect(body).not.toContain('ATTACHMENTS');
    expect(body).not.toContain('IC Name');
    const header = await xmlText('word/header2.xml');
    expect(header).toContain('Severe Weather Event');
    expect(header).toContain('09:30, 15/10/2026');
    await xmlText('word/numbering.xml');
    expect(zip.file('word/styles.xml')).not.toBeNull();
    expect(Object.keys(zip.files).filter((f) => f.startsWith('lighthouse/'))).toEqual([]);
  });
});
