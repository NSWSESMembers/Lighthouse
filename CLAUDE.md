# Lighthouse — notes for Claude

Chrome extension for NSW SES Beacon. Most active work is the LAD (tasking)
page in `src/pages/tasking/`; the Incident Statistics page (`stats.html`) is
`src/pages/stats/`, the Incident Summary page (`summary.html`) is
`src/pages/summary/`, the Incident Export page (`advexport.html`) is
`src/pages/advexport/`, the NITC Export page (`nitcexport.html`) is
`src/pages/nitcexport/` and the Team Summary page (`teamsummary.html`) is
`src/pages/teamsummary/`, the IAP Generator (`iapgenerator.html`) is
`src/pages/iapgenerator/` and the SITREP Generator (`sitrepgenerator.html`) is
`src/pages/sitrepgenerator/`, all built the same way (Bootstrap 5,
knockout-secure-binding, BeaconClient), with code shared between them in
`src/pages/shared/` (params, page setup, load ring, CSV, dates) and
`styles/pages/include/lighthouse-page.css`; shared Beacon API code is in
`src/shared/BeaconClient/`; AWS Lambda backends are in `lambda/`.

## Branches and PRs

- `master-dev` is the integration branch. Branch from `origin/master-dev` and
  open PRs into it; `master` is release-only and lags behind.
- PRs go to `NSWSESMembers/Lighthouse` (`gh pr create --repo NSWSESMembers/Lighthouse --base master-dev`).

## Commands

```sh
npm run dev       # webpack dev build -> dist/
npm run lint      # eslint, zero warnings allowed
npm test          # vitest (*.test.js next to the source)
```

## Running LAD without Beacon: `scripts/lad-docs`

A Playwright harness runs the built tasking page in the installed Google
Chrome against a mock Beacon with entirely fake data. No login or token
needed. Use it to reproduce bugs, check UI changes, and take screenshots.
Full details in `scripts/lad-docs/README.md`.

```sh
npm run dev                                         # required first: serves dist/pages/tasking.html
npm run lad:demo                                    # headed Chrome window
npm run lad:shots -- --only main --out <dir>        # headless screenshots (shot list in capture.mjs)
npm run lad:serve                                   # serve it on the LAN for a real iPad/phone (?trace=1 logs taps)
```

For ad-hoc scripted checks, write a throwaway `.mjs` that imports from
`scripts/lad-docs/launch.mjs` (adjust the path to where your script lives):

```js
import { launchLad, closeConfigAndLoad, settle } from './scripts/lad-docs/launch.mjs';
const { browser, page, scenario } = await launchLad({ now: '2026-10-15T10:00:00', verbose: true });
await settle(page, 800); // let the config modal render, or it won't close
await closeConfigAndLoad(page);
// `ko` is global in the page; ko.dataFor(row) gives the bound model, e.g. a Job for tr.job-row
await browser.close();
```

`launchLad` options: `headless`, `viewport`, `now`, `config` (pre-seeded
`lh-taskingConfig`), `remoteTab`, `verbose`, `scale`, and `jobCount` /
`teamCount` / `assetCount` (totals that scale the fake incidents, teams and
radio assets up to prod size; prod has about 2,300 assets). The hand-written
data is tiny, so check performance and DOM-size work at prod scale:
`pageFootprint(page)` reports elements, elements inside closed modals, the
biggest regions and map panes, and Chrome's node/listener counters, and
`npm run lad:demo -- --jobs 1000 --teams 60 --assets 2300 --footprint` prints
it every 30 s while you click around.

Benchmark code changes against their base with `npm run lad:bench` (details
and the base-worktree recipe in `scripts/lad-docs/README.md`).

`npm run lad:assets-check` is an end-to-end check of the asset layers (team
matching, matched/unmatched pins, the asset feed refresh); run it after
changing asset matching, asset markers or the asset fetch.

## Running Incident Statistics without Beacon: `scripts/stats-docs`

Same idea for `stats.html` (fake data in `scripts/stats-docs/scenario.mjs`).
`stats:check` is an end-to-end check run in Chrome (filtering, ranges,
refresh, errors); run it after changing the page. Details in
`scripts/stats-docs/README.md`.

```sh
npm run dev && npm run stats:check                 # end-to-end checks
npm run stats:demo                                 # headed Chrome window
npm run stats:shots -- --out docs/stats/images     # guide screenshots
```

The stats page imports dc.js from `dc/src/index.js` with its own d3 7
compat layer (`charts/dcD3Compat.js`): dc's dist bundle crashes on d3 7.

## Running Incident Summary without Beacon: `scripts/summary-docs`

Same idea for `summary.html` (fake data in `scripts/summary-docs/scenario.mjs`).
These harnesses are built on the shared page harness in `scripts/page-docs/`.
`summary:check` is an end-to-end check in Chrome; run it after changing the
page. Details in `scripts/summary-docs/README.md`.

```sh
npm run dev && npm run summary:check                    # end-to-end checks
npm run summary:demo                                    # headed Chrome window
npm run summary:shots -- --out docs/summary/images      # guide screenshots
```

## Running Incident Export without Beacon: `scripts/advexport-docs`

Same idea for `advexport.html` (incidents reuse `scripts/stats-docs/scenario.mjs`,
plus fake callers and ICEMS Ops Logs in `scripts/advexport-docs/scenario.mjs`).
`advexport:check` is an end-to-end check in Chrome, including the downloaded
CSV; run it after changing the page. Details in `scripts/advexport-docs/README.md`.

```sh
npm run dev && npm run advexport:check                  # end-to-end checks
npm run advexport:demo                                  # headed Chrome window
npm run advexport:shots -- --out docs/export/images     # guide screenshots
```

## Running NITC Export without Beacon: `scripts/nitcexport-docs`

Same idea for `nitcexport.html` (fake Non-Incident Task Cards in
`scripts/nitcexport-docs/scenario.mjs`). Opened from Beacon's NITC screen
"Export (Filtered)" button (`src/injectscripts/nitc/nitc.js`) with that
screen's filters. `nitcexport:check` is an end-to-end check in Chrome,
including both downloaded CSVs; run it after changing the page. Details in
`scripts/nitcexport-docs/README.md`.

```sh
npm run dev && npm run nitcexport:check                 # end-to-end checks
npm run nitcexport:demo                                 # headed Chrome window
npm run nitcexport:shots -- --out docs/nitc/images      # guide screenshots
```

## Running Team Summary without Beacon: `scripts/teamsummary-docs`

Same idea for `teamsummary.html` (fake teams, members and team history in
`scripts/teamsummary-docs/scenario.mjs`). Opened from the Lighthouse menu and
the Teams screen's "Summary Screen" button (`src/injectscripts/teams/teams.js`).
`teamsummary:check` is an end-to-end check in Chrome; run it after changing
the page. Details in `scripts/teamsummary-docs/README.md`.

```sh
npm run dev && npm run teamsummary:check                # end-to-end checks
npm run teamsummary:demo                                # headed Chrome window
npm run teamsummary:shots -- --out docs/teams/images    # guide screenshots
```


### Fixture data rules

`scenario.mjs` copies the _structure_ of real Beacon responses, but every
value (names, callsigns, ids, phones, addresses, plates) is invented. Never
copy values from `build/lad-samples/` (real payloads from
`npm run lad:samples`) into committed files, and never commit that folder.

## Test UI changes in dark mode before raising a PR

Check every UI/UX change in dark mode as well as light before opening a PR
(text contrast, backgrounds, borders, hover/active states, popups, modals).
In the harnesses: LAD takes `launchLad({ config: { darkMode: true } })`; the
other pages take `dark: true` (`scripts/page-docs/launchPage.mjs`), which
emulates a dark OS colour scheme.

## Gotchas

- **knockout-secure-binding.** `data-bind` attributes use a restricted parser:
  expressions, `!`, `&&`, comparisons and zero-arg calls are fine, but inline
  `function(d, e) {...}` with parameters, or any statement (`if`, etc.) in an
  inline function body, throws. Put the logic in a named view-model method and
  bind to it directly (`click: someMethod`).
- **Deferred KO updates.** The tasking page sets `ko.options.deferUpdates = true`,
  so subscribers run on a microtask, not when the observable is written. If a
  side effect has to happen in the same tick (e.g. a Leaflet layer being
  re-added before zooming to it), call `ko.tasks.runEarly()` first.
- **`credentials: 'omit'` in BeaconClient `request()`.** It's the default in
  `src/shared/BeaconClient/core/request.js`. Without it, extension pages send
  the user's Beacon cookies and Beacon returns 401 despite a valid bearer
  token. Keep it, and use it on any new direct `fetch` to Beacon.

- **IAP Generator save/load.** Save draft and Export write everything on the
  page to a `.iap.json` file (`lib/dataFile.js`), and there is no browser
  storage. Anything new the user can set must be in that file and come back on
  Load from file, and older files must still load; `dataFile.test.js` checks this.
- **SITREP Generator storage.** Report content goes only in Beacon Ops Log
  entries, tag 5 (8,000 characters each, split and merged by
  `lib/opsLogChunks.js`), and these are really written. Only an entry's author
  can edit it: `lib/opsLogEntries.js` edits own entries and writes new ones
  otherwise, or when edits keep failing. AWS (`lambda/sitrep-v2`, called by
  `lib/awsIndex.js`) keeps only the index of entries, and checkouts; its rules
  are in the Lambda's `rules.mjs`, and page tests run against the real handler
  through `lib/lambdaForTests.js`. `lib/sitrepStore.js` is the one way in or
  out. No PII may leave Beacon: the index takes Member IDs, HQs, numbers and dates.
  Anything new the user can set must be in `lib/sitrepRecord.js`;
  `sitrepRecord.test.js` checks it.

## User-facing docs

The LAD user guide (`docs/lad/`), the Incident Statistics guide
(`docs/stats/`), the Incident Summary guide (`docs/summary/`), the Incident
Export guide (`docs/export/`), the NITC Export guide (`docs/nitc/`), the Team
Summary guide (`docs/teams/`), the IAP Generator guide (`docs/iap/`), the SITREP
Generator guide (`docs/sitrep/`), the one-page Quick Reference Guides (`docs/quick/`) and What's New
(`docs/whats-new/index.md`) are synced to the website when a store build is published: `publish_prod.yml`
(`master`) updates the stable copy, `publish_dev.yml` (`master-dev`) the Development
Preview. For user-visible changes,
update the matching guide page and add a What's New entry in the same PR. Use
`npm run lad:shots` / `npm run stats:shots` / `npm run summary:shots` /
`npm run advexport:shots` / `npm run nitcexport:shots` /
`npm run teamsummary:shots` for guide screenshots.
