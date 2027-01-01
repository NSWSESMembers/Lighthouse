# Website docs

These folders are published to <https://lighthouse.ses.nsw.gov.au>:

| Folder | Published at |
| --- | --- |
| `docs/lad/` | [/guides/lad/](https://lighthouse.ses.nsw.gov.au/guides/lad/), the LAD user guide |
| `docs/stats/` | [/guides/stats/](https://lighthouse.ses.nsw.gov.au/guides/stats/), the Incident Statistics guide |
| `docs/summary/` | [/guides/summary/](https://lighthouse.ses.nsw.gov.au/guides/summary/), the Incident Summary guide |
| `docs/export/` | [/guides/export/](https://lighthouse.ses.nsw.gov.au/guides/export/), the Incident Export guide |
| `docs/nitc/` | [/guides/nitc/](https://lighthouse.ses.nsw.gov.au/guides/nitc/), the NITC Export guide |
| `docs/teams/` | [/guides/teams/](https://lighthouse.ses.nsw.gov.au/guides/teams/), the Team Summary guide |
| `docs/iap/` | [/guides/iap/](https://lighthouse.ses.nsw.gov.au/guides/iap/), the IAP Generator guide |
| `docs/sitrep/` | [/guides/sitrep/](https://lighthouse.ses.nsw.gov.au/guides/sitrep/), the SITREP Generator guide |
| `docs/quick/` | [Quick Reference Guides](https://lighthouse.ses.nsw.gov.au/guides.html#quick-reference) at `/guides/quick/<name>.html`, one printed page per topic |
| `docs/whats-new/` | [/whats-new/](https://lighthouse.ses.nsw.gov.au/whats-new/), changes in each release (the home page shows the latest three) |
| `docs/privacy/` | [/privacy/](https://lighthouse.ses.nsw.gov.au/privacy/), the privacy policy linked from the Chrome Web Store listing |

There are two copies of each, one per release channel:

| Branch | Extension | Published at |
| --- | --- | --- |
| `master` | Lighthouse (Chrome Web Store release) | `/guides/lad/`, `/guides/stats/`, `/guides/summary/`, `/guides/export/`, `/guides/nitc/`, `/guides/teams/`, `/guides/iap/`, `/guides/sitrep/`, `/guides/quick/`, `/whats-new/`, `/privacy/` |
| `master-dev` | Lighthouse Development Preview | `/preview/guides/lad/`, `/preview/guides/stats/`, `/preview/guides/summary/`, `/preview/guides/export/`, `/preview/guides/nitc/`, `/preview/guides/teams/`, `/preview/guides/iap/`, `/preview/guides/sitrep/`, `/preview/guides/quick/`, `/preview/whats-new/`, `/preview/privacy/` |

Both copies come from the same files, so you only ever write the docs once. A
change shows up in each copy when that channel's build is published to the
Chrome Web Store, the same as the code.
Preview pages have a banner linking to the stable page, and aren't indexed by
search engines.

The extension's guide links follow the build: the Development Preview build opens
the preview copy, and the production build opens the stable one. The stable URLs
never change, so links in older releases keep working.

## How it gets published

When a build is published to the store
([Publish Prod](../.github/workflows/publish_prod.yml) or
[Publish Dev Preview](../.github/workflows/publish_dev.yml)), the
[Sync Docs to Website](../.github/workflows/sync_website_docs.yml) workflow copies the docs
into
[NSWSESMembers/lighthouse.ses.nsw.gov.au](https://github.com/NSWSESMembers/lighthouse.ses.nsw.gov.au):
`master` into `guides/lad/`, `guides/stats/`, `guides/summary/`, `guides/export/`, `guides/nitc/`, `guides/teams/`, `guides/iap/`, `guides/sitrep/`, `guides/quick/`, `whats-new/` and `privacy/`, `master-dev` into
`preview/guides/lad/`, `preview/guides/stats/`, `preview/guides/summary/`, `preview/guides/export/`, `preview/guides/nitc/`, `preview/guides/teams/`, `preview/guides/iap/`, `preview/guides/sitrep/`, `preview/guides/quick/`, `preview/whats-new/` and `preview/privacy/`. GitHub Pages then builds it with Jekyll. The page layouts
and styles live in the website repo (`_layouts/`, `assets/site.css`), not here.

So each guide only describes features users of that build actually have. Merging
to `master` or `master-dev` publishes no docs until the next store build, and a
failed store upload doesn't sync either. To publish a docs-only fix without a store
build, run the Sync Docs to Website workflow by hand on that branch.

Write links to other pages as full `https://lighthouse.ses.nsw.gov.au/guides/lad/...`
or `.../whats-new/` URLs as usual. The `master-dev` sync rewrites them to the
`/preview/` pages.

Each sync also writes a version stamp on the website with the Lighthouse build
(e.g. `2026.10.06 build 3352a9f`, the same format as the extension's `version_name` in
chrome://extensions): `_data/lad_guide.yml` for `master`, `_data/lad_guide_preview.yml`
for `master-dev`. The guide shows it as "Written for Lighthouse …", meaning the
guide was last updated for that build.

The workflow needs a `WEBSITE_SYNC_TOKEN` repo secret: a fine-grained PAT (or GitHub
App token) with **Contents: read & write** on the website repo only. You can also
run it manually from the Actions tab.

## Updating the privacy policy

[`privacy/index.md`](privacy/index.md) is the policy the Chrome Web Store listing
links to (`https://lighthouse.ses.nsw.gov.au/privacy/`). Update it in the **same PR**
as any change to what data Lighthouse sends, stores or where it sends it (a new
backend route, host permission or third-party service), bump its "Last updated"
date, and keep the store's Privacy practices tab in step.

## Updating What's New

Add to [`whats-new/index.md`](whats-new/index.md) in the **same PR** as any
user-facing change, LAD or otherwise. Add bullets under a heading at the top for the
upcoming release (a short title, then an italic line with the date and release tag).
The comment at the top of the file has the full format.

## Updating the guides

Update the matching guide in the **same PR** as any user-facing change to LAD
(`docs/lad/`), Incident Statistics (`docs/stats/`), Incident Summary (`docs/summary/`),
Incident Export (`docs/export/`), NITC Export (`docs/nitc/`) or Team Summary (`docs/teams/`):

1. Edit the relevant page in the guide's folder, or add a new one.
2. Add a bullet to [What's New](whats-new/index.md), linking to the guide section.
3. Put screenshots in the guide's `images/` folder and use kebab-case names
   (`team-expanded.png`). Crop them to the relevant part of the UI, and blur or
   avoid real phone numbers. Each page has a harness that captures them from
   fake data: `npm run lad:shots` ([scripts/lad-docs](../scripts/lad-docs/README.md)),
   `npm run stats:shots -- --out docs/stats/images`
   ([scripts/stats-docs](../scripts/stats-docs/README.md)) and
   `npm run summary:shots -- --out docs/summary/images`
   ([scripts/summary-docs](../scripts/summary-docs/README.md)),
   `npm run advexport:shots -- --out docs/export/images`
   ([scripts/advexport-docs](../scripts/advexport-docs/README.md)),
   `npm run nitcexport:shots -- --out docs/nitc/images`
   ([scripts/nitcexport-docs](../scripts/nitcexport-docs/README.md)) and
   `npm run teamsummary:shots -- --out docs/teams/images`
   ([scripts/teamsummary-docs](../scripts/teamsummary-docs/README.md)).

## Quick reference guides

Each file in [`quick/`](quick/) is a one-page summary of a feature that already has
a section in a full guide. Add a Markdown file with `title`, `description`,
`nav_order` and `icon` (a name from the website's `_includes/guide-icon.html`) in
its front matter and it gets a card on the User Guides page. Leave out the `#`
heading, as the layout adds it. Keep it to one A4 page when printed, and update it
with the full guide when the feature changes.

## Conventions

- Every page starts with front matter:

  ```yaml
  ---
  title: Team Register    # used in the sidebar and the browser tab
  nav_order: 5            # position in the sidebar
  ---
  ```

- Link between pages with relative `.md` links, e.g.
  `[Tasking Status](team-register.md#tasking-status)`. These work when browsing on
  GitHub, and Pages rewrites them to `.html`.
- Mark a missing or outdated screenshot with `<!-- TODO: screenshot of ... -->` so
  it's easy to find with grep.
- Don't add a `README.md` inside `docs/lad/`, `docs/stats/`, `docs/summary/`,
  `docs/export/`, `docs/nitc/`, `docs/teams/`, `docs/whats-new/` or `docs/privacy/`. Jekyll would publish it as a page.

## Previewing locally

Check out the website repo next to this one, then:

```sh
rsync -a --delete docs/lad/ ../lighthouse.ses.nsw.gov.au/guides/lad/
rsync -a --delete docs/stats/ ../lighthouse.ses.nsw.gov.au/guides/stats/
rsync -a --delete docs/summary/ ../lighthouse.ses.nsw.gov.au/guides/summary/
rsync -a --delete docs/export/ ../lighthouse.ses.nsw.gov.au/guides/export/
rsync -a --delete docs/nitc/ ../lighthouse.ses.nsw.gov.au/guides/nitc/
rsync -a --delete docs/teams/ ../lighthouse.ses.nsw.gov.au/guides/teams/
rsync -a --delete docs/iap/ ../lighthouse.ses.nsw.gov.au/guides/iap/
rsync -a --delete docs/sitrep/ ../lighthouse.ses.nsw.gov.au/guides/sitrep/
rsync -a --delete docs/quick/ ../lighthouse.ses.nsw.gov.au/guides/quick/
rsync -a --delete docs/whats-new/ ../lighthouse.ses.nsw.gov.au/whats-new/
rsync -a --delete docs/privacy/ ../lighthouse.ses.nsw.gov.au/privacy/
# or, to preview the Development Preview copy, sync into preview/guides/lad/ and
# preview/whats-new/ instead and add a _data/lad_guide_preview.yml stamp
cd ../lighthouse.ses.nsw.gov.au
bundle exec jekyll serve   # needs the github-pages gem
# → http://localhost:4000/
```
