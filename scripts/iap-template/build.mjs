/*
  Turns a unit's Word IAP template into the shell the IAP Generator fills:
  static/templates/iap/storm.docx. The styles, theme, numbering, headers,
  footers and page setup are kept as they are; the body and the header's
  event type, time and date become placeholders (see
  src/pages/iapgenerator/lib/docx.js).

    node scripts/iap-template/build.mjs "path/to/PAR SES Storm IAP Template.docx"

  Personal and internal details are stripped: author names, custom
  properties, SharePoint metadata and linked picture addresses.
*/

import fs from 'node:fs';
import JSZip from 'jszip';

const [source, target = 'static/templates/iap/storm.docx'] = process.argv.slice(2);
if (!source) throw new Error('Usage: node scripts/iap-template/build.mjs <template.docx> [out.docx]');

const zip = await JSZip.loadAsync(fs.readFileSync(source));
const read = (name) => zip.file(name).async('string');
const write = (name, text) => zip.file(name, text, { createFolders: false });

/** Content controls become ordinary runs: their placeholders live in parts we drop. */
const unwrap = (xml) =>
  xml.replace(/<w:sdtPr>.*?<\/w:sdtPr>|<w:sdtEndPr\/>|<w:sdtEndPr>.*?<\/w:sdtEndPr>|<\/?w:sdt>|<\/?w:sdtContent>/gs, '');

/** Replaces the text of the run(s) reading `from` with a single token. */
function token(xml, from, name) {
  const texts = [...xml.matchAll(/<w:t(?: [^>]*)?>([^<]*)<\/w:t>/g)];
  for (let i = 0; i < texts.length; i++) {
    let joined = '';
    for (let j = i; j < texts.length && from.startsWith(joined + texts[j][1]); j++) {
      joined += texts[j][1];
      if (joined !== from) continue;
      for (let k = j; k >= i; k--) {
        const t = texts[k];
        const value = k === i ? `{{${name}}}` : '';
        xml = `${xml.slice(0, t.index)}<w:t xml:space="preserve">${value}</w:t>${xml.slice(t.index + t[0].length)}`;
      }
      return xml;
    }
  }
  throw new Error(`"${from}" not found in the template`);
}

/* ---- body ------------------------------------------------------------- */

const document = unwrap(await read('word/document.xml'));
const [infoTable, authTable] = document.match(/<w:tbl>.*?<\/w:tbl>/gs);
const sectPr = document.match(/<w:sectPr[ >](?:(?!<w:sectPr[ >]).)*<\/w:sectPr>(?=\s*<\/w:body>)/s)[0];

let info = infoTable;
info = token(info, 'Issue Number', 'ISSUE');
info = token(info, 'Event Number', 'NUMBER');
info = token(info, 'Event Type', 'TYPE');
info = token(info, 'Event Location', 'LOCATION');

let auth = authTable;
auth = token(auth, '[Role e.g. Planning Officer]', 'PREPARED_ROLE');
auth = token(auth, 'Prepared by name', 'PREPARED_NAME');
auth = token(auth, 'Incident Controller name', 'IC_NAME');

write('word/document.xml', document.replace(/<w:body>.*<\/w:body>/s, () => `<w:body>{{BODY}}${sectPr}</w:body>`));
// The SMEACS section bars, used exactly as they are. The template's seventh,
// Attachments, is left out.
const headings = [...document.matchAll(/<w:p(?: [^>]*)?>(?:(?!<\/w:p>).)*?<w:pStyle w:val="SESHeading1"\/>.*?<\/w:p>/gs)];
if (headings.length !== 7) throw new Error(`Expected 7 section headings, found ${headings.length}`);
write('lighthouse/headings.xml', headings.slice(0, 6).map((m) => m[0]).join('\n'));
write('lighthouse/info.xml', info);
write('lighthouse/auth.xml', auth);

/* ---- first page header ------------------------------------------------ */

let header = unwrap(await read('word/header2.xml'));
header = token(header, 'Severe Weather Event', 'TITLE');
header = token(header, 'Time', 'TIME');
header = token(header, 'Date', 'DATE');
// The logo links to an internal address: drop the link, keep the picture.
write('word/header2.xml', header.replace(/ r:link="[^"]*"|<a:hlinkClick[^>]*\/>/g, ''));
write(
  'word/_rels/header2.xml.rels',
  (await read('word/_rels/header2.xml.rels')).replace(/<Relationship [^>]*TargetMode="External"[^>]*\/>/g, ''),
);

for (const name of ['word/header1.xml', 'word/footer1.xml', 'word/footer2.xml']) write(name, unwrap(await read(name)));

/* ---- strip what the page has no use for ------------------------------- */

const DROP = /^(customXml\/|word\/glossary\/|docProps\/custom\.xml|\[trash\]\/)/;
Object.keys(zip.files)
  .filter((name) => DROP.test(name) || zip.files[name].dir)
  .forEach((name) => delete zip.files[name]);
for (const name of ['[Content_Types].xml', '_rels/.rels', 'word/_rels/document.xml.rels']) {
  write(
    name,
    (await read(name)).replace(/<(Override|Relationship) [^>]*(customXml|glossary|custom\.xml|custom-properties|\[trash\])[^>]*\/>/g, ''),
  );
}
write(
  'docProps/core.xml',
  (await read('docProps/core.xml')).replace(/(<(dc:creator|cp:lastModifiedBy|dc:title|cp:keywords)>)[^<]*/g, '$1'),
);

fs.writeFileSync(target, await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' }));
console.log(`Wrote ${target}`);
