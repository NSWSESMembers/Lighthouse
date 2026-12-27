/**
 * Comma lists in Spotlight commands, e.g. "task DEM01,DEM02 1206, 1210":
 * words joined by commas are one argument, a space alone starts the next.
 */
const PART = /"([^"]*)"?|(,)|([^\s,"]+)/g;

const parts = (text) => [...String(text || "").matchAll(PART)];

/** Is there a comma outside quotes? */
export function hasList(text) {
    return parts(text).some((m) => m[2]);
}

/**
 * The arguments after the command word, without any trailing "? radio".
 * `open` is set when the text ends on a comma, waiting for the next item.
 * @returns {{args: string[][], open: boolean, followUp: string}}
 */
export function splitLists(text) {
    const all = parts(text).slice(1);
    const at = all.findIndex((m) => m[3]?.startsWith("?"));
    const followUp = at === -1 ? "" : all.slice(at).map((m) => m[0]).join(" ");
    const args = [];
    let joining = false;
    for (const m of at === -1 ? all : all.slice(0, at)) {
        if (m[2]) {
            joining = args.length > 0;
            continue;
        }
        const item = (m[1] ?? m[3]).trim();
        if (!item) continue;
        if (joining) args[args.length - 1].push(item);
        else args.push([item]);
        joining = false;
    }
    return { args, open: joining, followUp };
}
