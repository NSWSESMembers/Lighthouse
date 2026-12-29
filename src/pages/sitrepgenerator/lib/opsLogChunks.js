/*
  Beacon Ops Log entries take at most 8,000 characters, and a large SITREP is
  longer than that. So a SITREP is stored as as many entries as it needs, and
  merged back into one when it is opened.

  Each entry is a header and a slice of the record:

    SITREP-PART <saveId> <part>/<parts>
    |...slice...|

  The bars keep any space at either end of a slice from being trimmed. Every
  save has its own saveId, so parts of different saves are never mixed, and a
  missing, repeated or foreign part is an error: half a SITREP is never opened.
*/

export const OPS_LOG_MAX_CHARS = 8000;

const PART = /^SITREP-PART (\S+) (\d+)\/(\d+)\r?\n\|([\s\S]*)\|$/;
const header = (saveId, part, parts) => `SITREP-PART ${saveId} ${part}/${parts}\n|`;

/** Not between the two halves of an emoji or the like. */
const splitsPair = (text, at) => at < text.length && /[\uD800-\uDBFF]/.test(text[at - 1]);

/**
 * @param {string} text  the record
 * @param {string} saveId  no spaces
 * @returns {string[]}  entry texts, none longer than `max`
 */
export function splitForOpsLog(text, saveId, max = OPS_LOG_MAX_CHARS) {
  // Room for the longest header there could be, and the closing bar.
  const room = max - header(saveId, 99999, 99999).length - 1;
  if (room < 2) throw new Error('The Ops Log limit is too small to hold a part.');
  const slices = [];
  for (let at = 0; at < text.length || !slices.length;) {
    let end = Math.min(at + room, text.length);
    if (splitsPair(text, end)) end -= 1;
    slices.push(text.slice(at, end));
    at = end;
  }
  return slices.map((slice, i) => `${header(saveId, i + 1, slices.length)}${slice}|`);
}

/**
 * @param {string[]} entries  the entry texts of one save, in any order
 * @returns {string}  the record
 */
export function mergeFromOpsLog(entries) {
  const parts = entries.map((entry) => {
    const found = PART.exec(String(entry));
    if (!found) throw new Error('An Ops Log entry isn’t part of a SITREP, or has been cut off.');
    const [, saveId, part, of, slice] = found;
    return { saveId, part: Number(part), of: Number(of), slice };
  });
  if (!parts.length) throw new Error('There are no Ops Log entries for this SITREP.');
  const [{ saveId, of }] = parts;
  if (parts.some((p) => p.saveId !== saveId || p.of !== of)) {
    throw new Error('The Ops Log entries are from different saves.');
  }
  const byNumber = new Map(parts.map((p) => [p.part, p.slice]));
  const numbers = Array.from({ length: of }, (_, i) => i + 1);
  if (parts.length !== of || !numbers.every((n) => byNumber.has(n))) {
    throw new Error(`Part of this SITREP is missing or repeated: ${byNumber.size} of ${of} parts found.`);
  }
  return numbers.map((n) => byNumber.get(n)).join('');
}
