/**
 * AWS Lambda, run daily by an EventBridge schedule: permanently removes events
 * and SITREPs deleted over 90 days ago. (Ordinary saves do the same for their own
 * headquarters; this reaches the ones nobody is using.)
 */

import { createStorage, s3Backend } from './storage.mjs';

export function createPurge({ storage, now: clock = () => new Date(), log = console.log }) {
  return async () => {
    const now = clock();
    const keys = await storage.keys();
    let failed = 0;
    for (const key of keys) {
      try {
        await storage.purge(key, now);
      } catch (error) {
        failed += 1;
        log(JSON.stringify({ msg: 'sitrep_purge_failed', key, name: error?.name, error: error?.message }));
      }
    }
    log(JSON.stringify({ msg: 'sitrep_purge', documents: keys.length, failed }));
    // So that the errors alarm goes off.
    if (failed) throw new Error(`Couldn’t purge ${failed} of ${keys.length} documents`);
  };
}

export const handler = createPurge({ storage: createStorage(s3Backend()) });
