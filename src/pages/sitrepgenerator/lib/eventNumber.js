/*
  The Event Number is optional. AWS needs one for every event and allows each
  only once per headquarters, so an event without one is given a made-up number
  that is never shown, in Lighthouse or in Beacon.
*/

import { newId } from './newId.js';

const FORM = /^\d+\/\d+$/;
/** The Lambda's limit (lambda/sitrep-v2/validate.mjs). */
const LONGEST = 32;
const HIDDEN = 'NONE-';

/** What is wrong with a typed event number, or ''. Blank is fine. */
export function eventNumberProblem(number) {
  const typed = String(number || '').trim();
  return !typed || (FORM.test(typed) && typed.length <= LONGEST) ? '' : 'Use the form 26/2627, or leave it blank.';
}

export const hiddenEventNumber = () => `${HIDDEN}${newId()}`;

/** The number as people may see it: '' for a made-up one. */
export const shownEventNumber = (number) => (String(number || '').startsWith(HIDDEN) ? '' : String(number || ''));
