const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

// The newest entry on the What's New page (docs/whats-new/index.md), baked
// into the build. The Lighthouse menu in Beacon marks What's New until the
// user opens it, and only again once a later build ships a changed newest
// entry, so an update with no new notes doesn't draw attention.
function latestWhatsNew(markdown) {
  const text = markdown.replace(/<!--[\s\S]*?-->/g, '');
  const match = text.match(/^## (.+)$[\s\S]*?(?=^## |(?![\s\S]))/m);
  if (!match) return { id: '', title: '' };
  const entry = match[0].trim();
  return {
    id: crypto.createHash('sha1').update(entry).digest('hex').slice(0, 12),
    title: match[1].trim(),
  };
}

function readLatestWhatsNew(file = path.resolve(__dirname, 'docs/whats-new/index.md')) {
  return latestWhatsNew(fs.readFileSync(file, 'utf8'));
}

module.exports = { latestWhatsNew, readLatestWhatsNew };
