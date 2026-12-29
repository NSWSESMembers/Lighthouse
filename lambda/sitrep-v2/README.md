# SITREP index Lambda (v2)

The index behind the **SITREP Generator** (`src/pages/sitrepgenerator/`, through
`lib/awsIndex.js`). The reports themselves are only in Beacon's Ops Log, which
the browser reads and writes with the user's own token. This keeps which entries
make up each SITREP, of which event, at which headquarters, its status, and who
has it checked out.

**No personal information may reach AWS**, in storage or in logs: only Member
IDs, headquarters ids and names, event and SITREP numbers, dates and Ops Log
entry ids. `validate.mjs` picks out and checks every field that is kept, and
drops the rest. Never log a request body or a token.

Any signed-in Beacon member can list, edit and delete any headquarters' SITREPs.
Every change is logged with their Member ID.

## Routes (`/lad_v2/sitrep/...`)

| Route | |
| --- | --- |
| `GET /events?hqType=&hqId=` | A headquarters' events that have a SITREP, newest first |
| `POST /events` | Reserve an event number, for 15 minutes unless a SITREP is saved |
| `DELETE /events/{eventId}` | Delete an event and its SITREPs |
| `GET /events/{eventId}/issues` | An event's SITREPs, highest number first |
| `POST /events/{eventId}/save-check` | Would this save be allowed? Changes nothing |
| `POST /events/{eventId}/issues` | Record a save |
| `DELETE /events/{eventId}/issues/{n}` | Delete a SITREP, and the event with its last |
| `POST /events/{eventId}/issues/{n}/checkout` | Take a SITREP, from whoever has it |
| `GET /events/{eventId}/issues/{n}/checkout?checkoutId=` | Does a checkout still stand? |
| `POST /events/{eventId}/issues/{n}/release` | Check a SITREP back in |

Errors are `{ error, message, by? }`; `message` is shown to the user.

## Files

| File | |
| --- | --- |
| `index.mjs` | Routes, identity, audit log |
| `rules.mjs` | What is allowed, as pure functions over one headquarters' document |
| `validate.mjs` | The fields accepted, and their formats |
| `storage.mjs` | S3, and the only file that knows about it |
| `purge.mjs` | Daily removal of what was deleted over 90 days ago (a second function) |
| `sitrep.test.mjs` | Unit tests, run by `npm test` from the repo root (invented data) |

The page's own tests (`sitrepStore.test.js`, `SitrepGeneratorPageVM.test.js`) also
run against this handler, with its data in memory (`lib/lambdaForTests.js`).

No packages to bundle: `@aws-sdk/client-s3` is part of the Lambda Node.js runtime.

## Storage

One JSON document per headquarters, `sitrep/<envHash>/<hqType>-<hqId>.json`.
`envHash` is a hash of the authorizer's `platform` (`prod`, `train` or `dev`, from
the token's verified issuer), so production, training and test
Beacon never mix. A change is written only if the document hasn't changed since
it was read (S3 conditional writes); after losing that race 3 times the answer is
`409 busy`, which the page retries.

S3 rather than DynamoDB because it needs no service this project doesn't already
use, and a headquarters has only a handful of editors at once. If `busy` answers
become common, `storage.mjs` is the file to replace.

Deleting hides at once and is permanent after 90 days. The bucket keeps
overwritten versions for another 90 days as a backup, so a deleted record is
completely gone after about 180.

## Deploy

Deployed on 29 December 2026 in `ap-southeast-2`, with the bucket `lh-sitrep-syd`
and the rule `LH-SitrepPurge-daily`. To update the code, zip the five files in
step 3 and give the zip to both functions:

```sh
cd lambda/sitrep-v2 && rm -f /tmp/sitrep.zip
zip -q /tmp/sitrep.zip index.mjs rules.mjs validate.mjs storage.mjs purge.mjs
for f in LH-Sitrepv2 LH-SitrepPurgev2; do
  aws lambda update-function-code --region ap-southeast-2 --function-name $f \
    --zip-file fileb:///tmp/sitrep.zip --query CodeSha256
done
```

How it was set up:

1. **Authorizer**: `LH-BeaconAuthorizerV2` must return `platform` in its context.
   The deployed one does (the copy in `lambda/authorizer-v2` is older and doesn't,
   so don't redeploy from it as it is). Without it every request here is a 403.
2. **Bucket**: a new private one (block all public access), used for nothing else.
   Turn on versioning, and add a lifecycle rule that permanently deletes
   noncurrent versions after 90 days.
3. **Functions**: two, both Node.js 22.x with 256 MB, and both with `index.mjs`,
   `rules.mjs`, `validate.mjs`, `storage.mjs` and `purge.mjs`:
   - `LH-Sitrepv2`: handler `index.handler`, timeout 10 seconds.
   - `LH-SitrepPurgev2`: handler `purge.handler`, timeout 5 minutes.
   - Environment variable on both: `BUCKET_NAME`, the bucket from step 2.
4. **Permissions**: each role needs its own log group, `s3:GetObject` and
   `s3:PutObject` on `arn:aws:s3:::<bucket>/sitrep/*`, and `s3:ListBucket` on
   `arn:aws:s3:::<bucket>` **with no prefix condition**: without it S3 answers 403
   instead of 404 for a headquarters with no document yet, and its first event
   fails.
5. **API Gateway**: on the HTTP API that serves
   `lambda.lighthouse-extension.com/lad_v2/...`, add the ten routes above, with
   exactly the path parameter names `{eventId}` and `{n}`. Integrate each with
   `LH-Sitrepv2` (payload format 2.0) and attach **LH-BeaconAuthorizerV2**. CORS
   must allow `GET`, `POST` and `DELETE`, and the `Content-Type` and
   `Authorization` headers. If `OPTIONS` is a route rather than the API's CORS
   setting, it has no authorizer. Throttle these routes to 20 requests a second,
   burst 50.
6. **Schedule**: an EventBridge schedule that runs `LH-SitrepPurgev2` once a day.
7. **Logs and alarms**: keep both log groups 90 days. Alarm on errors in either
   function, on `sitrep_error` lines (faults are answered with a 500, so don't
   count as function errors), and on `busy` answers, with the metric filter `{ $.msg = "sitrep_audit" && $.result = "busy" }`.
   The alarms (`LH-Sitrep*`) don't notify anyone until given an SNS topic.

## Check it after deploying

With a token from a signed-in **training** Beacon tab:

```sh
API=https://lambda.lighthouse-extension.com/lad_v2/sitrep
curl -s -H "Authorization: Bearer $TOKEN" "$API/events?hqType=unit&hqId=1"   # {"events":[]}
curl -s -o /dev/null -w '%{http_code}\n' "$API/events?hqType=unit&hqId=1"    # 401
```

Then, with two members on two computers on training Beacon: create an event, see
it on the other computer, take the SITREP over, check the first can't save,
publish, start the next issue, delete it and reload. This depends on one member
being able to read another's Ops Log entries, including at another headquarters.
