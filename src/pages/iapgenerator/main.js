/*
  IAP Generator page (pages/iapgenerator.html).

  Opened from Beacon's Lighthouse menu, under Community Projects. Builds an
  Incident Action Plan in SMEACS order from a template; see
  viewmodels/IapGeneratorPageVM.js. The menu link carries the selected HQ's
  name (`hqName`); Beacon is only asked for incident numbers, by the
  Situation generator.
*/

import { parsePageParams } from '../shared/params.js';
import { blockUnlessOpenedFromBeacon } from '../../shared/beaconEnvironments.js';
import { colourScheme, markPage, guideUrl, withKnockout } from '../shared/pageSetup.js';
import { IapGeneratorPageVM } from './viewmodels/IapGeneratorPageVM.js';
import { registerRichTextBinding } from './components/richText.js';
import { PDF_FONT_FILES } from './lib/pdf.js';
import { hostPatternFor, requestHostPermission } from '../../shared/optionalHostPermission.js';
import BeaconClient from '../../shared/BeaconClient.js';
const BeaconToken = require('../lib/shared_token_code.js');

// css order reasons... load this last
import '../../../styles/pages/iapgenerator.css';

const params = parsePageParams(window.location.search);
blockUnlessOpenedFromBeacon(params);
colourScheme();

const MIME = {
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  pdf: 'application/pdf',
  'iap.json': 'application/json',
};

function download(name, content, extension) {
  const url = URL.createObjectURL(new Blob([content], { type: MIME[extension] }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function fetchOk(path) {
  const response = await fetch(path);
  if (!response.ok) throw new Error(`${path} not found (${response.status})`);
  return response;
}

const dataUrl = (blob) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });

async function loadPdfAssets() {
  const base64 = async (path) => dataUrl(await (await fetchOk(path)).blob());
  const fonts = await Promise.all(
    PDF_FONT_FILES.map(async (file) => [file, (await base64(`../templates/iap/fonts/${file}`)).split(',')[1]]),
  );
  return {
    logo: (await base64('../templates/iap/ses-logo.jpeg')).replace(/^data:[^;]*/, 'data:image/jpeg'),
    fonts: Object.fromEntries(fonts),
  };
}

document.addEventListener('DOMContentLoaded', function () {
  markPage(params.source);

  withKnockout(function (ko) {
    registerRichTextBinding(ko);
    const vm = new IapGeneratorPageVM({
      hqName: new URLSearchParams(window.location.search).get('hqName'),
      params,
      guideUrl: guideUrl('iap'),
      client: BeaconClient,
      download,
      loadShell: async () => (await fetchOk('../templates/iap/storm.docx')).arrayBuffer(),
      loadPdfAssets,
      confirm: (question) => window.confirm(question),
      print: () => window.print(),
      sendMessage: (message) => new Promise((resolve) => chrome.runtime.sendMessage(message, resolve)),
      // Asking says yes when the loaded manifest doesn't list the host, as after
      // an update before the extension is reloaded, so check what was granted.
      requestPermission: async (url) =>
        (await requestHostPermission(url)) && chrome.permissions.contains({ origins: [hostPatternFor(url)] }),
    });
    window.iapGeneratorPageVM = vm; // for browser tests and the console

    ko.applyBindings(vm);
    const picker = document.getElementById('iap-file');
    // Delegated: the Event details button is drawn again each time that step is.
    document.addEventListener('click', (e) => {
      if (e.target.closest('.iap-load')) picker.click();
    });
    picker.addEventListener('change', async () => {
      await vm.openFile(picker.files[0]);
      picker.value = ''; // so the same file can be chosen again
    });
    vm.step.subscribe(() => window.scrollTo(0, 0));
    document
      .getElementById('lh-support-open')
      .addEventListener('click', () => document.getElementById('lh-support').showModal());
    window.addEventListener('keydown', (e) => {
      // Escape closes the support window by itself, and nothing behind it.
      if (e.key !== 'Escape' || document.getElementById('lh-support').open) return;
      if (vm.exported()) vm.closeExported();
      else if (vm.generator() || vm.warnings()) vm.closeGenerator();
      else if (vm.previewFull()) vm.halfPreview();
    });
    window.addEventListener('beforeunload', (e) => {
      if (vm.unsaved()) e.preventDefault();
    });
    document.title = vm.pageTitle;
    document.body.style.opacity = '1';

    BeaconToken.fetchBeaconTokenAndKeepReturningValidTokens(params.host, params.source, ({ token }) =>
      vm.setToken(token),
    );
  });
});
