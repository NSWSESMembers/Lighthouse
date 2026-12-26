/*
  The data file Save draft and Export download: everything on the page, so the
  plan can be loaded again later. Nothing is kept in the browser.

  Anything new the user can set has to survive the round trip, and files saved
  before it existed have to keep loading: dataFile.test.js checks both.
*/

import { sanitise } from './richText.js';
import { planFromTemplate } from './plan.js';

const APP = 'lighthouse-iap';

/** Template blocks renamed since a file may have been saved: old to new. */
const RENAMED = { 'Warnings Current': 'Current Warnings' };

/**
 * Gives a template's blocks whatever they have gained since the file was
 * saved (a list, a generator), leaving everything in the file as it was.
 */
function addNewFeatures(saved) {
  planFromTemplate(saved.templateId).sections.forEach((blocks, i) => {
    blocks.forEach((fresh) => {
      const block = saved.sections[i].find((b) => !b.custom && b.title === fresh.title);
      if (!block) return;
      Object.entries(fresh).forEach(([key, value]) => {
        if (!(key in block)) block[key] = value;
      });
    });
  });
}

/**
 * Checks a saved plan and sanitises its rich text, wherever it came from.
 *
 * @returns {object|null}  null if it isn't a usable plan
 */
function readPlan(draft) {
  try {
    if (!draft || draft.version !== 1 || draft.sections.length !== 6 || !draft.details) return null;
    draft.sections.forEach((blocks) => blocks.forEach((b) => {
      b.html = sanitise(b.html);
      if (!b.custom) b.title = RENAMED[b.title] || b.title;
      // Earlier files kept the settings' wording apart from the block's own.
      if (typeof b.extra === 'string') b.html = sanitise(b.html + b.extra);
      delete b.extra;
      delete b.wording;
    }));
    // Earlier files let this be left out.
    draft.sections[0]
      .filter((b) => !b.custom && b.title === 'Current Situation')
      .forEach((b) => Object.assign(b, { locked: true, include: true }));
    draft.objectives = draft.objectives.map((o) => ({
      name: sanitise(o.name),
      strategies: o.strategies.map(sanitise),
    }));
    addNewFeatures(draft);
    return draft;
  } catch {
    return null;
  }
}

export const dataFileText = (plan) => JSON.stringify({ app: APP, version: 1, ...plan }, null, 2);

/** @returns {object|null}  null if the text isn't an IAP data file */
export function readDataFile(text) {
  try {
    const data = JSON.parse(text);
    return data.app === APP ? readPlan(data) : null;
  } catch {
    return null;
  }
}
