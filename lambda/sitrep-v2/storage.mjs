/*
  Where the index is kept, and the only file that knows about S3: one JSON
  document per headquarters, sitrep/<envHash>/<hqType>-<hqId>.json.

  Every change is read, applied and written back only if nobody else has written
  since (S3 conditional writes), and otherwise done again from the fresh copy.
*/

import { RuleError, emptyDocument, prune } from './rules.mjs';

const PREFIX = 'sitrep/';
const ATTEMPTS = 3;

export const documentKey = ({ env, hqType, hqId }) => `${PREFIX}${env}/${hqType}-${hqId}.json`;

/** Thrown by a backend's put when the document has changed since it was read. */
export class LostRace extends Error {}

/**
 * @param {object} backend  s3Backend() or memoryBackend()
 * @param {object} [deps]
 * @param {(ms: number) => Promise<void>} [deps.wait]  between attempts
 */
export function createStorage(backend, { wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms)) } = {}) {
  /** @param {(doc: object) => any} action  may run more than once */
  async function change(key, now, action) {
    for (let attempt = 1; ; attempt++) {
      const { text, etag } = await backend.get(key);
      const doc = text ? JSON.parse(text) : emptyDocument();
      const before = JSON.stringify(doc);
      const result = action(doc);
      if (JSON.stringify(doc) === before) return result;
      prune(doc, now);
      try {
        await backend.put(key, JSON.stringify(doc), etag);
        return result;
      } catch (error) {
        if (!(error instanceof LostRace)) throw error;
        if (attempt >= ATTEMPTS) throw new RuleError(409, 'busy', 'Please try again.');
        await wait(Math.random() * 100 * attempt);
      }
    }
  }

  return {
    async read(key) {
      const { text } = await backend.get(key);
      return text ? JSON.parse(text) : emptyDocument();
    },
    change,
    /** Drop what is past keeping from one document. */
    purge: (key, now) => change(key, now, (doc) => prune(doc, now)),
    keys: () => backend.keys(PREFIX),
  };
}

/** For tests: behaves as S3's conditional writes do. */
export function memoryBackend() {
  const items = new Map(); // key -> { text, etag }
  let writes = 0;
  return {
    items,
    async get(key) {
      return items.get(key) || { text: null, etag: null };
    },
    async put(key, text, etag) {
      if ((items.get(key)?.etag ?? null) !== etag) throw new LostRace();
      items.set(key, { text, etag: `"${++writes}"` });
    },
    async keys(prefix) {
      return [...items.keys()].filter((key) => key.startsWith(prefix));
    },
  };
}

// Loaded on first use: the SDK comes with the Lambda runtime, not this repo. By
// name, because Vitest looks for what a literal import() names before running it.
const SDK = '@aws-sdk/client-s3';

export function s3Backend(bucket = process.env.BUCKET_NAME) {
  let loaded;
  const s3 = () => {
    if (!bucket) throw new Error('BUCKET_NAME is not set');
    loaded ??= import(/* @vite-ignore */ SDK).then((sdk) => ({ sdk, client: new sdk.S3Client({}) }));
    return loaded;
  };
  return {
    async get(key) {
      const { sdk, client } = await s3();
      try {
        const found = await client.send(new sdk.GetObjectCommand({ Bucket: bucket, Key: key }));
        return { text: await found.Body.transformToString(), etag: found.ETag };
      } catch (error) {
        if (error.name === 'NoSuchKey') return { text: null, etag: null };
        throw error;
      }
    },
    async put(key, text, etag) {
      const { sdk, client } = await s3();
      try {
        await client.send(
          new sdk.PutObjectCommand({
            Bucket: bucket,
            Key: key,
            Body: text,
            ContentType: 'application/json',
            ...(etag ? { IfMatch: etag } : { IfNoneMatch: '*' }),
          }),
        );
      } catch (error) {
        // 412: changed since it was read. 409: another write at the same moment.
        if ([409, 412].includes(error.$metadata?.httpStatusCode)) throw new LostRace();
        throw error;
      }
    },
    async keys(prefix) {
      const { sdk, client } = await s3();
      const keys = [];
      let token;
      do {
        const page = await client.send(
          new sdk.ListObjectsV2Command({ Bucket: bucket, Prefix: prefix, ContinuationToken: token }),
        );
        keys.push(...(page.Contents || []).map((item) => item.Key));
        token = page.NextContinuationToken;
      } while (token);
      return keys;
    },
  };
}
