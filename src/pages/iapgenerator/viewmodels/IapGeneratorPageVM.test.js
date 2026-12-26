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
      'Still to fill: Event location, Event number, Event type. Choose a template or Blank SMEACS.',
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
    control.personnel()[0].role('Operations Officer');
    control.personnel()[0].name('Alex Demo');
    expect(vm.previewHtml()).toContain('<p>Key Personnel:</p><ul><li>Operations Officer - Alex Demo</li></ul>');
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
    expect(contact.name()).toBe('HQ/ICC');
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
