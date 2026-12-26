/*
  What a plan still needs before it can be exported: every included block
  written, each objective named and given a strategy, and the rows in
  Communications and Key IMT Personnel complete. Untick a block to leave it out.
*/

import { EXECUTION_INDEX } from './templates.js';
import { contactNeedsDetail, locationProblem, personProblem, radioProblem } from './plan.js';
import { blockRows } from './document.js';

const written = (html) => !!String(html || '').replace(/<[^>]*>|&nbsp;/g, '').trim();

function commsMissing(block) {
  // A row is wanted until it is removed, blank or not.
  return [
    block.radio.some(radioProblem) && 'both fields of each radio channel',
    ...block.contacts.map((c) => {
      if (!c.name.trim()) return 'a name for each contact';
      return contactNeedsDetail(c) && `a phone or email for ${c.name.trim()}`;
    }),
  ];
}

const isEmpty = (block) => {
  const rows = blockRows(block);
  return !written(block.html) && !block.genericLinks && !rows.locations.length && !(block.personnel || []).length;
};

/** The names of a text block's own mandatory fields that are empty. */
export function blockFields(block) {
  if (block.kind !== 'text' || !block.include) return [];
  const title = block.title.trim();
  return [!title && 'Block heading', isEmpty(block) && (title || 'Block text')].filter(Boolean);
}

function blockMissing(block) {
  if (block.kind === 'priorities') return [];
  const title = block.title.trim();
  const heading = !title && 'a heading for each block';
  if (block.kind === 'comms') return [heading, ...commsMissing(block)];
  const people = (block.personnel || []).some(personProblem);
  return [
    heading,
    isEmpty(block) && `the ${title || 'block'} text`,
    people && 'a role and name for Key IMT Personnel',
    (block.locations || []).some(locationProblem) && 'a Location name for each welfare location',
  ];
}

export const objectiveFields = (objective) =>
  [!written(objective.name) && 'Objective name', !objective.strategies.some(written) && 'Strategy'].filter(Boolean);

const objectiveMissing = (objective, i) => [
  !written(objective.name) && `a name for Objective ${i + 1}`,
  !objective.strategies.some(written) && `a strategy for Objective ${i + 1}`,
];

/**
 * @param {{sections: object[][], objectives: object[]}} plan  plain data
 * @returns {{section: number, items: string[]}[]}  only the sections that need something, in order
 */
export function requiredMissing({ sections, objectives }) {
  return sections
    .map((blocks, section) => {
      const items = [
        ...(section === EXECUTION_INDEX ? objectives.flatMap(objectiveMissing) : []),
        section === EXECUTION_INDEX && !objectives.length && 'at least one objective',
        ...blocks.filter((b) => b.include).flatMap(blockMissing),
      ].filter(Boolean);
      return { section, items: [...new Set(items)] };
    })
    .filter((s) => s.items.length);
}
