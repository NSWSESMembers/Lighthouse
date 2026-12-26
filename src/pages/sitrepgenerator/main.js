/*
  SITREP Generator page (pages/sitrepgenerator.html).

  Opened from Beacon's Lighthouse menu, under Community Projects. The menu link
  carries the selected HQ's name (`hqName`), as the IAP Generator's does.
  Beacon is asked for headquarters only.
*/

import { parsePageParams } from '../shared/params.js';
import { blockUnlessOpenedFromBeacon } from '../../shared/beaconEnvironments.js';
import { colourScheme, markPage, guideUrl, withKnockout } from '../shared/pageSetup.js';
import { SitrepGeneratorPageVM } from './viewmodels/SitrepGeneratorPageVM.js';
import { registerRichTextBinding } from '../iapgenerator/components/richText.js';
import { registerRedSinceBinding } from './components/redSince.js';
import { PDF_FONT_FILES } from './lib/pdf.js';
import { LEVELS, iconPath } from './lib/warnings.js';
import { hostPatternFor, requestHostPermission } from '../../shared/optionalHostPermission.js';
import BeaconClient from '../../shared/BeaconClient.js';
const BeaconToken = require('../lib/shared_token_code.js');

// css order reasons... load this last
import '../../../styles/pages/sitrepgenerator.css';

const params = parsePageParams(window.location.search);
blockUnlessOpenedFromBeacon(params);
colourScheme();

const MIME = {
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  pdf: 'application/pdf',
  'sitrep.json': 'application/json',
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
  // The fonts are the IAP Generator's.
  const fonts = await Promise.all(
    PDF_FONT_FILES.map(async (file) => [file, (await base64(`../templates/iap/fonts/${file}`)).split(',')[1]]),
  );
  const icons = await Promise.all(LEVELS.map(async ({ key }) => [key, await base64(iconPath(key))]));
  return {
    icons: Object.fromEntries(icons),
    logo: (await base64('../templates/sitrep/ses-logo.jpeg')).replace(/^data:[^;]*/, 'data:image/jpeg'),
    fonts: Object.fromEntries(fonts),
  };
}

document.addEventListener('DOMContentLoaded', function () {
  markPage(params.source);

  withKnockout(function (ko) {
    registerRichTextBinding(ko);
    registerRedSinceBinding(ko);
    const vm = new SitrepGeneratorPageVM({
      hqName: new URLSearchParams(window.location.search).get('hqName'),
      params,
      guideUrl: guideUrl('sitrep'),
      client: BeaconClient,
      download,
      loadShell: async () => (await fetchOk('../templates/sitrep/sitrep.docx')).arrayBuffer(),
      loadPdfAssets,
      confirm: (question) => window.confirm(question),
      print: () => window.print(),
      sendMessage: (message) => new Promise((resolve) => chrome.runtime.sendMessage(message, resolve)),
      // Asking says yes when the loaded manifest doesn't list the host, as after
      // an update before the extension is reloaded, so check what was granted.
      requestPermission: async (url) =>
        (await requestHostPermission(url)) && chrome.permissions.contains({ origins: [hostPatternFor(url)] }),
    });
    window.sitrepGeneratorPageVM = vm; // for browser tests and the console

    ko.applyBindings(vm);
    const picker = document.getElementById('sr-file');
    // One picker for both buttons; `next` says which asked.
    let next = false;
    ['sr-open-file', 'sr-next-issue'].forEach((id) =>
      document.getElementById(id).addEventListener('click', () => {
        next = id === 'sr-next-issue';
        picker.click();
      }),
    );
    picker.addEventListener('change', async () => {
      await vm.openFile(picker.files[0], { next });
      picker.value = ''; // so the same file can be chosen again
    });
    document
      .getElementById('lh-support-open')
      .addEventListener('click', () => document.getElementById('lh-support').showModal());
    window.addEventListener('keydown', (e) => {
      // Escape closes the support window by itself, and nothing behind it.
      if (e.key !== 'Escape' || document.getElementById('lh-support').open) return;
      if (vm.exported()) vm.closeExported();
      else if (vm.dialog()) vm.dialog(null);
      else if (vm.previewFull()) vm.halfPreview();
    });
    window.addEventListener('beforeunload', (e) => {
      if (vm.unsaved()) e.preventDefault();
    });
    vm.step.subscribe(() => window.scrollTo(0, 0));
    document.title = vm.pageTitle;
    document.body.style.opacity = '1';

    BeaconToken.fetchBeaconTokenAndKeepReturningValidTokens(params.host, params.source, ({ token }) =>
      vm.setToken(token),
    );
  });
});
