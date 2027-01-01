/*
  Beacon Ops Log entries take at most 8,000 characters, and a large SITREP is
  longer than that. So the record is gzipped, written as base64 to as many
  entries as it needs, and put back together when it is opened.

  Each entry is a header and a slice:

    SITREP-GZ <saveId> <part>/<parts>
    |...slice...|

  The bars keep any space at either end of a slice from being
  trimmed. Every save has its own saveId, so parts of different saves are never mixed, and a
  missing, repeated or foreign part is an error: half a SITREP is never opened.
*/

export const OPS_LOG_MAX_CHARS = 8000;

const PART = /^SITREP-GZ (\S+) (\d+)\/(\d+)\r?\n\|([\s\S]*)\|$/;
const header = (saveId, part, parts) => `SITREP-GZ ${saveId} ${part}/${parts}\n|`;

const through = (data, transform) => new Response(new Response(data).body.pipeThrough(transform));

async function compress(text) {
  const bytes = new Uint8Array(await through(text, new CompressionStream('gzip')).arrayBuffer());
  let binary = '';
  // A block at a time: a call takes only so many arguments.
  for (let at = 0; at < bytes.length; at += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(at, at + 0x8000));
  }
  return btoa(binary);
}

function decompress(base64) {
  const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
  return through(bytes, new DecompressionStream('gzip')).text();
}

/**
 * @param {string} text  the record
 * @param {string} saveId  no spaces
 * @returns {Promise<string[]>}  entry texts, none longer than `max`
 */
export async function splitForOpsLog(text, saveId, max = OPS_LOG_MAX_CHARS) {
  // Room for the longest header there could be, and the closing bar.
  const room = max - header(saveId, 99999, 99999).length - 1;
  if (room < 1) throw new Error('The Ops Log limit is too small to hold a part.');
  const packed = await compress(text);
  const slices = [];
  for (let at = 0; at < packed.length; at += room) slices.push(packed.slice(at, at + room));
  return slices.map((slice, i) => `${header(saveId, i + 1, slices.length)}${slice}|`);
}

/**
 * @param {string[]} entries  the entry texts of one save, in any order
 * @returns {Promise<string>}  the record
 */
export async function mergeFromOpsLog(entries) {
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
  const joined = numbers.map((n) => byNumber.get(n)).join('');
  try {
    return await decompress(joined);
  } catch (error) {
    throw new Error('This SITREP’s Ops Log entries have been changed or damaged.', { cause: error });
  }
}
