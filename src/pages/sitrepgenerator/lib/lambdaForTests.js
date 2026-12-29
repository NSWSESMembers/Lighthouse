/*
  For tests only: awsIndex.js talking to the real Lambda handler
  (lambda/sitrep-v2) with its data in memory, so the two sides can't drift.
*/

import { createHandler } from '../../../../lambda/sitrep-v2/index.mjs';
import { createStorage, memoryBackend } from '../../../../lambda/sitrep-v2/storage.mjs';
import { SITREP_INDEX_URL, createAwsIndex } from './awsIndex.js';

/** API Gateway's part: which route a path is, and its parameters. */
const ROUTES = [
  '/events',
  '/events/{eventId}',
  '/events/{eventId}/issues',
  '/events/{eventId}/save-check',
  '/events/{eventId}/issues/{n}',
  '/events/{eventId}/issues/{n}/checkout',
  '/events/{eventId}/issues/{n}/release',
].map((route) => [route, new RegExp(`^${route.replace(/\{(\w+)\}/g, '(?<$1>[^/]+)')}$`)]);

/** A backend with nothing in it, to share between several members' indexes. */
export function lambdaForTests({ now, log = () => {} } = {}) {
  const backend = memoryBackend();
  const handler = createHandler({ storage: createStorage(backend, { wait: async () => {} }), now, log });

  const fetchAs = (memberId, platform) => async (url, { method, body }) => {
    const { pathname, searchParams } = new URL(url);
    const path = pathname.slice(new URL(SITREP_INDEX_URL).pathname.length);
    const [route, pattern] = ROUTES.find(([, p]) => p.test(path));
    const params = Object.entries(pattern.exec(path).groups || {}).map(([k, v]) => [k, decodeURIComponent(v)]);
    const answer = await handler({
      requestContext: {
        http: { method },
        routeKey: `${method} /lad_v2/sitrep${route}`,
        authorizer: { lambda: { sub: memberId, platform } },
      },
      pathParameters: Object.fromEntries(params),
      queryStringParameters: Object.fromEntries(searchParams),
      body,
    });
    return new Response(answer.body || null, { status: answer.statusCode });
  };

  return {
    backend,
    fetchAs,
    /** The index as one signed-in member's page has it. */
    indexFor: (memberId = '40000002', { platform = 'prod', ...deps } = {}) =>
      createAwsIndex({ token: () => 't', fetchImpl: fetchAs(memberId, platform), wait: async () => {}, ...deps }),
  };
}
