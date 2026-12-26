/*
  Open LAD in a visible Chrome window against the fake demo data, for
  clicking around / manual screenshots. Close the window (or Ctrl+C) to exit.

    npm run dev && npm run lad:demo
    npm run lad:demo -- --verbose     # log mock traffic and page errors
    npm run lad:demo -- --jobs 1000 --teams 60 --assets 2300   # about prod size
    npm run lad:demo -- --footprint   # print the page's size every 30 s

  --jobs, --teams and --assets are totals (see buildScenario in scenario.mjs).
  --footprint prints pageFootprint (launch.mjs) after a garbage collection:
  numbers that keep climbing while you use the page point at a leak, and a
  region far bigger than what it shows points at hidden DOM.
*/

import { launchLad, pageFootprint } from './launch.mjs';

const arg = (name) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? Number(process.argv[i + 1]) : undefined;
};
const { browser, page } = await launchLad({
  headless: false,
  verbose: process.argv.includes('--verbose'),
  jobCount: arg('jobs'),
  teamCount: arg('teams'),
  assetCount: arg('assets'),
});
console.log('LAD demo running with fake data -- close the browser window to exit.');

if (process.argv.includes('--footprint')) {
  const list = (rows) => rows.slice(0, 4).map(([label, n]) => `${label} ${n}`).join(', ');
  const report = async () => {
    try {
      const f = await pageFootprint(page);
      const at = new Date().toLocaleTimeString('en-AU', { hour12: false });
      console.log(`[${at}] elements ${f.elements}  closed modals ${f.closedModalElements}  nodes ${f.nodes}  listeners ${f.listeners}`);
      console.log(`           regions: ${list(f.regions)}`);
      console.log(`           panes:   ${list(f.panes)}`);
    } catch { /* page closing */ }
  };
  report();
  const timer = setInterval(report, 30000);
  browser.on('disconnected', () => clearInterval(timer));
}

await new Promise((resolve) => browser.on('disconnected', resolve));
