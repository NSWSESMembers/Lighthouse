// API Gateway HTTP API Lambda authorizer (REQUEST type, simple responses,
// payload format 2.0) for the /lad_v2/... routes. Centralizes the Beacon
// token check that used to be duplicated in each of the five lad_v2
// Lambdas — same trusted-issuer allow-list, same JWKS verification, same
// required scope, via the shared verifyBeaconToken.mjs (see TRUSTED_ISS env
// var to add/remove issuers).
//
// On success, `sub` (the Beacon member id) and `platform` (a short
// prod/train/dev label derived from the token's `iss` - keep
// ISS_TO_PLATFORM in sync with TRUSTED_ISS) are returned in `context`,
// which API Gateway forwards to the backend Lambda at
// event.requestContext.authorizer.lambda — so downstream handlers don't
// need the raw token to know who's calling or which environment they're
// being called from.
import { verifyBeaconToken } from './verifyBeaconToken.mjs';

const ISS_TO_PLATFORM = {
  'https://identity.ses.nsw.gov.au/core': 'prod',
  'https://identitytrain.ses.nsw.gov.au/core': 'train',
  'https://identitydev.ses.nsw.gov.au/core': 'dev',
};

export const handler = async (event) => {
  const authHeader = event.headers?.authorization || event.headers?.Authorization;

  try {
    const claims = await verifyBeaconToken(authHeader);
    const sub = String(claims.sub || claims.client_id || 'unknown');
    const iss = String(claims.iss || 'unknown');
    const platform = ISS_TO_PLATFORM[iss] || iss;

    console.log(JSON.stringify({ msg: 'beacon_auth', fn: 'authorizer-v2', userId: sub, platform }));

    return {
      isAuthorized: true,
      context: { sub, platform },
    };
  } catch (err) {
    console.log(JSON.stringify({
      msg: 'beacon_auth_denied',
      fn: 'authorizer-v2',
      path: event.rawPath,
      error: err?.message || String(err),
    }));
    return { isAuthorized: false };
  }
};
