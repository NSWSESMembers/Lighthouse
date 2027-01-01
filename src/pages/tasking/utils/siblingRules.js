// Bootstrap's reboot has `legend + * { clear: left; }`. A sibling rule whose
// right-hand side is `*` is checked against every element, so Chrome marks
// every parent as depending on its children's order. After that, removing any
// element restyles its parent's whole subtree: each Incidents row the list
// dropped restyled the other ~11,000 elements of the list (about 20 ms each
// time), and the same happened to the map's marker pane. tasking.css has
// `fieldset > * { clear: left; }` in its place, which lays out the same.
//
// Bootstrap arrives through an @import in tasking.css that webpack's loaders
// can't reach, so the rule is deleted from the page instead. Run this right
// after the CSS loads and before the page is drawn: Chrome never clears the
// marks, so deleting the rule later only helps partly.
export const DROPPED_SELECTORS = ['legend + *'];

export function dropCostlySiblingRules(sheets = document.styleSheets) {
    let dropped = 0;
    for (const sheet of sheets) {
        let rules;
        try {
            rules = sheet.cssRules;
        } catch {
            continue; // a cross-origin sheet can't be read
        }
        for (let i = rules.length - 1; i >= 0; i--) {
            if (DROPPED_SELECTORS.includes(rules[i].selectorText)) {
                sheet.deleteRule(i);
                dropped++;
            }
        }
    }
    return dropped;
}
