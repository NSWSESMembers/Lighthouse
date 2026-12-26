// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { describe, it, expect, vi } from 'vitest';
import JSZip from 'jszip';
import { PDF_FONT_FILES } from '../lib/pdf.js';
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
    expect(vm.previewHtml()).toContain('Storm activity across Demo City.');
  });

  it('lists key personnel under Control, with the phone optional', () => {
    const vm = started();
    const control = vm.sections[4].blocks()[0];
    expect(control.personnel.data()).toEqual([{ role: 'Incident Controller', name: '', phone: '' }]);
    expect(vm.previewHtml()).not.toContain('Key IMT Personnel');
    control.personnel()[0].role('Operations Officer');
    control.personnel()[0].name('Alex Demo');
    expect(vm.previewHtml()).toContain('<p>Key IMT Personnel:</p><ul><li>Operations Officer - Alex Demo</li></ul>');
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
    const [where, hq, frao] = vm.settings();
    expect(control.html()).toContain('Storm Operations');
    expect(control.extra()).toContain('<b>Flood Rescue</b>');
    expect(control.extra()).toContain('All flood rescue incidents are under the control of NSW Police');
    expect(control.extra()).not.toContain('non-rescue');
    expect(vm.previewHtml()).toContain('The Demo City Unit Incident Controller remains in control');
    expect(command.extra()).not.toContain('Flood Rescue');
    expect(command.extra()).toContain('support agency personnel');

    frao.value('Yes');
    expect(control.extra()).toContain('control of the {hq} Incident Controller');

    where.value('Another HQ');
    hq.value('Demo <Zone>');
    expect(control.extra()).not.toContain('two Incident Controllers');
    expect(control.extra()).toContain('the Demo &#60;Zone&#62; Incident Controller');
    expect(control.html()).toContain('Storm Operations');
    expect(command.extra()).toContain('Demo &#60;Zone&#62; Flood Rescue Cell/IMT');
    frao.value('No');
    expect(control.extra()).toContain('control of NSW Police');
    expect(command.extra()).toContain('Flood Rescue Cell/IMT');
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

    // A hand edit survives saving and loading.
    control.extra('<p>My flood wording</p>');
    vm.save();
    const again = new IapGeneratorPageVM();
    await again.openFile({ name: 'a.iap.json', text: async () => download.mock.calls[0][1] });
    expect(again.sections[4].blocks()[0].extra()).toBe('<p>My flood wording</p>');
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

  it('includes added blocks and welfare locations, and leaves unticked blocks out', () => {
    const vm = started();
    const [situation, , , admin] = vm.sections;
    situation.addBlock();
    const added = situation.blocks().at(-1);
    added.title('Road closures');
    expect(added.custom).toBe(true);
    const welfare = admin.blocks().find((b) => b.locations);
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
    expect(contact.needsDetail()).toBe(true);
    contact.email('ic@example.com');
    expect(contact.needsDetail()).toBe(false);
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
