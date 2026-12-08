# La Cordobesa

Website and staff app for La Cordobesa Pastelería Argentina, Frankfurt am Main.

- **Public site** (`/`): German landing page with menu, specials, opening hours and a table reservation form, also in
  Spanish (`/es`) and English (`/en`).
- **Gallery** (`/gallery`): photos of the venue, food and events, uploaded by staff under `/staff/gallery`.
- **Pre-orders** (`/vorbestellen`): empanadas by the dozen, a torta for Saturday. Staff mark dishes as pre-orderable
  per dish under `/staff/karte` and work the inbox under `/staff/vorbestellungen`.
- **Waitlist**: a full day offers a waitlist instead of a dead end; staff work it under `/staff/warteliste`.
- **Feiern & Catering** (`/catering`): inquiries for birthdays, Firmenfeiern, Taufen and catering, worked as a small
  lead pipeline under `/staff/anfragen`.
- **Staff app** (`/staff`): installable PWA where the team confirms reservations and edits menu, specials, gallery, hours and settings.
- **Numbers** (`/staff/zahlen`): covers per day/week/month, no-show and cancellation rates, the weekday pattern, and
  the most pre-ordered dishes.
- **Visitors** (`/staff/besucher`): consent-free analytics. The browser sends one beacon per pageview, form step,
  contact click and Web Vital to `/api/a` (own origin, no cookies or storage, silent under Do Not Track); the server
  drops bots, validates against closed lists and bumps a daily counter through `track_event` (secret key only). No
  visitor id and no per-visitor row exists, so the numbers are visits, not people. Degrades silently if the migration
  `20261015085039` is not applied.

## Languages

German, Spanish (Argentine) and English (British). German is the default and stays **unprefixed** (`/`, `/karte`); Spanish lives under
`/es/...` and English under `/en/...`.

English was dropped once and came back (issue #104). Adding a language is mechanical: `LOCALES` in
[`src/lib/i18n.ts`](src/lib/i18n.ts), a dictionary, a route group, and a migration if the guest-facing RPCs
(`request_reservation`, `request_preorder`) and the `locale` CHECK constraints have to accept the new code.
English needed `20261015101518_english_locale.sql` for exactly that. Until a deploy's migration is applied, the old
RPCs coerce an unknown locale to `de`, so an English booking still succeeds, it is just stored and answered in German.

- **One root layout per language.** `app/(de)/layout.tsx`, `app/(es)/layout.tsx` and `app/(en)/layout.tsx` each render their own `<html>`,
  so `lang` is `de-DE`, `es-AR` or `en-GB` depending on which group the URL fell into. This is the reason for the route
  groups; it is the only way to get `<html lang>` right without middleware. The cost is a full page load when
  crossing between them, which happens exactly once per visit: when somebody switches language.
- **No middleware.** Locale rewriting in `proxy.ts` would put an edge function in front of every public request and
  break the "public site stays fully static" promise below. Instead each page has one thin wrapper per URL shape
  (`app/(de)/karte/page.tsx`, `app/(es)/es/karte/page.tsx`, `app/(en)/en/karte/page.tsx`) over one shared view in `src/components/pages/`. Every
  variant prerenders and the German URLs never moved.
- **The 404** is `app/global-not-found.tsx`, not `not-found.tsx`: with a root layout per language there is no single
  layout a global 404 could be composed from, so it renders its own document. Needs `experimental.globalNotFound`.
- **Copy** lives in [`src/lib/dictionaries/`](src/lib/dictionaries). `de.ts` defines the shape and `es.ts` and `en.ts` are typed
  against it, so a missing key is a build error rather than a blank spot. Interpolation uses functions, not
  `{placeholder}` strings, so the compiler checks the arguments too. That also means client components import the
  dictionary rather than receiving it as a prop, since a function cannot cross the RSC boundary.
- **Staff-entered content** is not in the dictionaries. Dish *names* are already Spanish and work in every language (they are not translated);
  `menu_items.description_es` (migration `20261012102608`) is optional and falls back to the German description, and
  `/es` says so rather than quietly showing German text under a Spanish heading (the staff Karte editor has no field for either translation any more; saving a dish leaves stored ones untouched). `description_en` works the same way
  for `/en`: empty means the German text, marked as German. Specials and category labels are deliberately not translatable: a special
  lives for a few days, and asking the team to write each one twice is how a feature stops being used.
- **The staff app is in Spanish**, while Impressum and Datenschutzerklärung remain German: a legal translation would be a second
  legally-relevant text to keep correct. A reader who arrives from `/es` or `/en` (`?von=`) gets a short note in their
  language saying the legal page is German only. Guest e-mails follow the language the guest booked in.

## Stack

- [Next.js 16](https://nextjs.org) (App Router, Cache Components) + Tailwind v4
- [Supabase](https://supabase.com) — Postgres, Row Level Security, Auth (production project `lacordobesa`; local development uses Supabase CLI)
- Deployed on Vercel

## Run locally

Install Docker and the [Supabase CLI](https://supabase.com/docs/guides/local-development/cli/getting-started), then:

```bash
npm install
supabase start                 # starts a disposable local database and applies migrations + seeds
npm run dev                    # local Supabase is wired in automatically
```

Open http://localhost:3000. The staff area is at http://localhost:3000/staff. `npm run test:integration`,
`npm run test:e2e`, and `npm run build:local` also use the local stack. `npm run db:reset` reapplies all migrations
and seeds. Tests that write to the database reject remote URLs, including production.

## Environments

Only the production deployment on Vercel uses the production Supabase project (`lacordobesa`,
`iabpugtwgjqldlzjjgqj`). Local development and CI use a fresh local Supabase stack; no shared staging
project or Supabase credentials are needed. The app's `src/lib/supabase/env.ts` guard prevents production
access outside the production deployment. To reach live data deliberately for a one-off command, set
`ALLOW_PRODUCTION_DB=1` for that command.

Create schema changes in a migration, verify them against local Supabase with `npm run db:reset`, then
apply reviewed migrations to production with the Supabase CLI. Production currently has all 44 checked-in
migrations applied.

**Vercel deploys `main` and nothing else.** There is no preview environment: no preview URLs, no preview
environment variables, no deployment for a branch or a pull request. Build minutes are scarce and nobody
reviews previews, so the project runs without them. Two settings keep it that way:

- [`vercel.json`](vercel.json) sets `git.deploymentEnabled` to `{"**": false, "main": true}`, so a push to any
  other branch creates no deployment at all (minimatch, and a branch matching one `true` rule wins).
- The project's Ignored Build Step is `if [ "$VERCEL_ENV" = "production" ]; then exit 1; else exit 0; fi`
  (exit 0 means skip), which also catches a preview somebody triggers by hand with `vercel deploy`.

So the way to see a change before it ships is `npm run dev` against the local Supabase stack, not a preview URL.

## Staff accounts

New team members get a personal sign-up link, made by an admin under `/staff/team` ("Invitar con un enlace").
The link is shown once (only its SHA-256 is stored, table `staff_invites`), is valid for 7 days, works for a
single account and can be revoked from the same page. It is a bearer credential until it is used, so send it
to one person only. The invite is claimed atomically on every signup request. A new account is confirmed and
allow-listed with the team role, then signed in to `/staff`. The old shared `STAFF_SIGNUP_TOKEN` link is retired
and the variable is no longer read; delete it from the environments.

Staff sign in with a short **name** and password (no e-mail). Supabase Auth is e-mail based, so each name maps
to `<name>@staff.lacordobesa.local` (see [`src/lib/staff.ts`](src/lib/staff.ts)).

Being signed in is not enough: the account also needs a row in `public.staff` (the allowlist from migration
`20261012074936`, which `is_staff()` checks). The shared signup link and admin-only Team page create this row together with
the Auth user. For manual recovery, adding a staff member in the Supabase dashboard is two steps:

1. **Authentication → Users → Add user**, e-mail `maria@staff.lacordobesa.local`, a password, **Auto Confirm** on.
2. **SQL Editor** — allow-list that user (copy the UUID from the users table, or match on the e-mail):

   ```sql
   insert into public.staff (user_id)
   select id from auth.users where email = 'maria@staff.lacordobesa.local'
   on conflict do nothing;
   ```

Skipping step 2 leaves an account that logs in and is then rejected everywhere ("Esta cuenta no tiene acceso
al equipo.", the staff app is in Spanish). To revoke access, delete the `public.staff` row (the login itself keeps working but
sees nothing). Keep "Allow new users to sign up" turned off under Authentication → Providers → Email: the shared
link uses the server-side admin API and does not require public Supabase signup.

Auth hardening (dashboard settings, not in migrations): Authentication → Sign In / Providers → Email → set
**Minimum password length to 8** (raise it later if you want) and turn on **Prevent use of leaked passwords** (HaveIBeenPwned; Pro plan).
Both only apply when a password is set or changed, so reset any older short staff passwords.

## Database

Schema lives in [`supabase/migrations`](supabase/migrations) and is already applied to the cloud project; seed
content is in [`supabase/seed.sql`](supabase/seed.sql), and the menu in
[`supabase/seed_menu.sql`](supabase/seed_menu.sql), which runs after it on a fresh database. After changing the
schema, regenerate the types:

```bash
# Local Supabase running (`supabase start`)
supabase gen types typescript --local > src/lib/database.types.ts
```

How reservations work:

- Guests call the `request_reservation` RPC (via a Server Action). It checks opening hours, closures, lead time,
  party size and seat capacity (overlapping reservations × duration) inside one transaction and inserts a
  `pending` row. Guests can never read the reservations table.
- Abuse limits live inside `request_reservation` (migrations `20261012054547` and `20261012085300`): text length caps, max 3 requests per
  phone/e-mail per 24 h, one open booking per phone per day, and a site-wide cap of 15/hour and 80/24 h. The quota
  checks, the capacity check and the insert all run under one site-wide advisory lock (`20261012085300`), so a concurrent burst
  cannot slip past the counts. Guest moves (`move_reservation_by_token`) take the same lock since `20261012215040`.
  Tune the constants at the top of the function.
- Per-visitor limits sit in front of every public form (`src/lib/public-forms.ts`, migrations `20261012215042` and
  `20261014072715`). The phone limits alone do not stop a script that rotates numbers: it fills the evenings with
  fake pending bookings and then trips the site-wide cap, which turns real guests away. The Server Actions hash the
  visitor's address (keyed SHA-256, kept 24 h) and take a unit from `take_request_quota` before calling the RPC.
- The limit binds because the six form RPCs (`request_reservation`, `request_preorder`, `request_event_inquiry`,
  `join_waitlist`, `subscribe_broadcast`, and `request_broadcast_email` since `20261029074029`) no longer accept the
  publishable key. That key ships in every browser, so until `20261014072715` a script could call
  `request_reservation` and its siblings directly and never pass the quota; now they are granted to `service_role`
  only and anon gets `permission denied for function`. What anon still reaches on purpose: `reservation_availability`
  (read-only; the booking Server Action calls it uncached, per request, on the publishable key), the manage-link RPCs,
  where the guest's token is the credential, and `confirm_broadcast_email`, where the emailed one-time token is. There is no Vercel firewall rule in front of the forms.
- **`SUPABASE_SECRET_KEY` is therefore required, not optional.** Without it `createPrivilegedClient()` throws and
  every public form fails to submit; it no longer degrades to "no per-visitor limit". It is set for `production` in
  Vercel; local development gets its local secret key from the Supabase CLI. A new deployment environment needs it before the forms work.
- Staff confirm/cancel in the staff area; the WhatsApp button pre-fills a confirmation message that includes the
  guest's own management link.
- Guests manage their booking at `/reservierung/<manage_token>`: cancel it, or move it to another slot (at most three
  times). `manage_token` is 18 random bytes as hex, generated by a column default, and is the only credential; the page
  is `noindex` with `referrer: no-referrer`. `cancel_reservation_by_token` and `move_reservation_by_token` re-run the
  same capacity and lead-time checks as `request_reservation`, and a moved booking goes back to `pending` so the
  restaurant confirms the new time. A cancellation hands the seats straight back to `reservation_availability`.
- Rules live in `site_settings` under key `reservations`. The *Einstellungen* form only carries bookings on/off, seats
  (`capacity_seats`) and maximum party size; slot size, sitting length, lead time, horizon and last seating keep their
  defaults (`DEFAULT_RESERVATION_SETTINGS` in `src/lib/data.ts`, mirrored in `reservation_settings()`) unless the row is
  edited directly, and saving the form preserves any such stored value.

How pre-orders work (migration `20261012094815`): the public form calls `request_preorder`, which validates the pickup
window against opening hours and closures, enforces the same per-phone and site-wide quotas as `request_reservation`,
and checks every line against `menu_items.is_preorderable`. `preorder_lines` **snapshots** the dish name, unit and price
at order time, so a later menu edit or a deleted dish cannot rewrite what a guest ordered. Guests see and cancel their
order at `/vorbestellung/<manage_token>`; `ready` orders are deliberately not cancellable online, because they are
already baked. Rules live in `site_settings` under key `preorders`; *Einstellungen* only switches pre-orders on or off (lead time,
horizon and line limits keep their stored values or the defaults). No money changes hands online,
guests pay at pickup.

Specials list (migrations `20261012100835`, `20261012215041`, `20261029074029`): `specials` had no distribution channel, so only a
visitor who happened to open the site ever saw one. Guests opt in on the menu page (`/karte#specials`, right under the specials), and
staff send from the "Enviar a clientes" section of `/staff/specials` (`/staff/broadcast` redirects there) with a per-guest `wa.me` link. **Double opt-in:** a sign-up is stored unconfirmed,
the guest then sends the restaurant a prefilled WhatsApp from that number, and staff press "bestätigen" when it
arrives. Only confirmed rows are offered for sending, so a stranger's number entered by someone else never gets a
message. E-mail sign-ups appear only when the transactional mail sender is configured. They receive a one-time
confirmation link; its token is hashed in the database and confirmed only after the guest submits the confirmation
page, so mail link scanners do not subscribe them. Confirmed e-mail addresses are shown to staff as a BCC list.
**Not an automated sender**: the WhatsApp Cloud
API needs a Meta Business account, a verified number and approved templates, none of which exist yet; swapping the
sender later does not change the table. Consent is stored as evidence, not a boolean: `consent_text` snapshots the exact
wording shown (`optin.consent` in [`src/lib/dictionaries/`](src/lib/dictionaries), one sentence per channel and language), with `consented_at` and `source`, and every message
carries a one-click `/abmelden/<token>` link. Subscribing an already-subscribed contact returns silently rather than
erroring, so the endpoint cannot be used to test whether a number is on the list.

Waitlist (migration `20261012100456`): when every slot on a day exists but none has a free seat, the wizard offers
`/staff/warteliste` instead of a dead end. One entry per phone number per day, compared on the normalised `phone_key`,
so the same guest tapping twice does not push somebody else down the list. Deliberately **not** an automatic allocation
queue: who gets a freed table is the restaurant's judgement, so staff see the list per day in signup order and call
down it. A cancellation or a move already returns the seats to `reservation_availability`, which is what makes the list
worth keeping.

Event inquiries (migration `20261012095610`) are leads, not bookings: there is no capacity to check and no slot to
hold, so `event_inquiries` is a pipeline (`new`, `in_progress`, `quoted`, `won`, `lost`). Date and headcount are both
nullable, because those are usually what the guest wants to discuss. Occasion and budget band are check-constrained to
the sets in [`src/lib/events.ts`](src/lib/events.ts) so the staff list can group on them.

Landing-page photos (migration `20261012101400`): the page shipped with one bundled JPEG and a gallery seeded with SVG
illustrations, so the most appetising thing a restaurant has, its own photography, could not reach the page visitors
land on. Staff now tick *"Auf der Startseite zeigen"* per photo for the strip, and *"Als Hauptbild"* for the large photo
in *Besuch uns*. The hero is one choice, so it is `site_settings.hero.gallery_item_id` rather than a second flag two
rows could both carry; if that photo is deleted the bundled JPEG comes back. The strip prefers the Instagram feed
([`src/lib/instagram.ts`](src/lib/instagram.ts)) when `INSTAGRAM_ACCESS_TOKEN` and `INSTAGRAM_USER_ID` are set, falls
back to the featured photos, and is absent entirely when there is neither. An expired token hides the section rather
than breaking the page.

Gallery: `gallery_items` (migration `20261012085100`) plus a public Supabase Storage bucket `gallery`; only allow-listed staff can
upload or delete. Images are shrunk in the browser (max 1800 px JPEG) before upload and served through `next/image`.
The seed illustrations were removed in favour of real photos (`20261127084320_drop_gallery_illustrations.sql`).

Both public pages emit schema.org JSON-LD ([`src/lib/structured-data.ts`](src/lib/structured-data.ts)): the landing
page a `Restaurant` graph with address and opening hours, `/karte` a `Menu` graph. That is what lets Google show the
hours and a menu link in the search result; check changes with the
[Rich Results Test](https://search.google.com/test/rich-results). Facts we do not have (coordinates, a price range)
are left out on purpose rather than guessed.

The contact section embeds Google Maps as a click-to-load iframe (no request to Google until the visitor clicks, see
the Datenschutz page and the `frame-src` entry in the CSP in `next.config.ts`).

The numbers page aggregates in TypeScript ([`src/lib/staff-stats.ts`](src/lib/staff-stats.ts)) over one bounded query
per table rather than in SQL: a 20-seat bakery produces a few hundred reservations a quarter, so the window fits in
memory and no migration stands between the team and their numbers. The functions are pure, so they can be exercised on
their own. A "cover" counts seats, not bookings, and never counts a cancelled or no-show booking. Rates keep their
denominator ("3 von 48") and report `null` rather than 0 % when there is nothing to divide by.

Public content (menu, specials, hours, gallery) is cached with `use cache` and invalidated from the staff actions, so the
landing page stays a static shell served from the CDN. The cached getters in `src/lib/data.ts` and
`src/lib/preorders.ts` throw when a Supabase read fails (`unwrap()`), so an outage never caches an empty menu or
"closed every day"; Next keeps serving the last good entry and retries. `getActiveSpecials` uses the `minutes`
profile because "today" is part of its entry.

Confirmation mail: when staff confirm a reservation, `setReservationStatus` mails the guest through Resend
([`src/lib/mail.ts`](src/lib/mail.ts), template in [`src/lib/mail-templates.ts`](src/lib/mail-templates.ts)) and records
`confirmation_sent_at`. The send can never undo the confirmation: it is best effort, and whenever it did not succeed the
staff card says so and offers a retry. Set `RESEND_API_KEY` and `MAIL_FROM` to switch it on; without them nothing is
sent and the card reports "nicht konfiguriert".

## Logo, favicon and home-screen icons

Everything that is not a page but still shows the logo (tab icon, "Add to Home Screen" tile, the two
web app manifests, schema.org `logo`) is listed in [`src/lib/brand.ts`](src/lib/brand.ts), with where
each file is used. To swap in the official logo: replace `public/assets/logo.svg` and
`public/assets/favicon.svg` (the simplified mark for 16 to 32 px), then run `npm run icons`, which
regenerates `public/favicon.ico` and everything in `public/icons/`. The Instagram and WhatsApp
profile pictures are uploaded by hand in those apps. The public site and the staff area are two
separate installable apps (`/manifest.webmanifest`, `/staff.webmanifest`).

## Photos from the owners' shared album

The owners add photos, each with a caption, to one shared iCloud album on their phones. Twice a day
[`.github/workflows/sync-album.yml`](.github/workflows/sync-album.yml) runs
[`scripts/sync-album.mjs`](scripts/sync-album.mjs), which brings the new ones into the gallery:

1. **Read the album through its public link.** With "Public Website" switched on, an album has a link
   of the form `https://www.icloud.com/sharedalbum/#...`, and that link is the only credential the sync
   has. It opens that one album, read-only. Nobody signs in to iCloud, so nothing else in anyone's photo
   library is reachable, by this script or by an agent working on this repository.
2. **Skip what the site already has.** The site keeps a ledger (`gallery_imports`) of every album photo
   it has taken, keyed by Apple's id for the photo. A photo staff later delete under `/staff/gallery`
   stays on the ledger, so it does not come back. Removing a photo from the album does not remove it
   from the site; delete it under `/staff/gallery`.
3. **Brand it** ([`scripts/lib/brand-photo.mjs`](scripts/lib/brand-photo.mjs)): at most 2000 px, the
   phone's own metadata dropped (location included), the emblem in the bottom right corner, and the
   venue's name, copyright line and web address written into EXIF and XMP.
4. **Hand it to the site** at `/api/gallery-sync`, which stores it and refreshes the cached gallery.
   The script holds a bearer token for that endpoint and no Supabase key.

The caption becomes the gallery caption (160 characters). A hashtag in it files the photo:
`#comida` / `#essen` / `#food`, `#local` / `#lokal` / `#venue`, `#evento` / `#event` / `#feier`.
Without one it is filed as food, and staff can change it under `/staff/gallery`. Videos are skipped.

Setting it up, once:

- In Photos, open the shared album, tap the people icon and switch on **Public Website**; copy the link.
- `openssl rand -hex 32`, and store the result as `GALLERY_SYNC_TOKEN` on Vercel (production) and as a
  GitHub Actions secret of the same name. Store the album link as the Actions secret `ICLOUD_ALBUM_URL`.
- Apply migration `20261121132200_gallery_imports.sql`.

To see what a run would produce without uploading anything:
`ICLOUD_ALBUM_URL=... OUT_DIR=/tmp/album node scripts/sync-album.mjs`. A failing run opens the issue
"Album sync is failing" and the next passing run closes it. The album endpoints are not a documented
Apple API, so that issue is also how a change on Apple's side would show up.

## Tests

```bash
npm run check            # lint + typecheck + unit tests. The gate for a commit, and what branch protection requires.
npm run test:unit        # the unit tests alone (or test:unit:coverage)
npm run test:integration # the database suite, against local Supabase
npm run test:e2e         # browser tests; needs `npm run dev` in another terminal
npm run check:full       # all of the above, before a release
npm run test:matrix      # the browser suite as Chrome, Firefox, Safari and four phones/tablets (a few minutes)
```

CI (`.github/workflows/tests.yml`) runs two jobs on every push to `main`, every pull request and nightly at 05:10 UTC:
`check` (hermetic) and `local` (a production build, then the database and browser suites against a fresh local
Supabase stack). Each suite is followed by `.github/assert-ran.mjs`, which fails the job when too few tests passed, so a
suite that skipped everything is red, not green. Which job a merge requires is branch-protection configuration, not
something in the repository; the nightly run is read in the morning, so look at it. `tests/README.md` has the detail.

Node's own test runner drives both suites and no test dependency was added: the unit tests use
native TypeScript stripping with a small resolver hook for the `@/` alias, and the browser tests
use the `playwright` package `npm run shots` already needed. `tests/unit/` covers the pure
functions (dates in the shop's timezone, locale routing, dictionary parity, the numbers page's
aggregations, guest links). `tests/e2e/` drives a real browser against a real server for layout,
behaviour, accessibility and performance, signed in and signed out. See
[`tests/README.md`](tests/README.md).

`npm run lint` is `oxlint --deny-warnings`, so its findings are *warnings*: read the exit code,
never grep the output for "error".

### Security gate

Tests are the only reviewer of a pull request that merges itself, so every pull request is also read by
[`.github/workflows/security.yml`](.github/workflows/security.yml). It runs on `pull_request_target`: the copy on
`main` judges each PR, and a PR cannot edit its own gate. It calls `security-gate.yml` in paullorb/cicd (that
README, "Security gate", explains it), which reads the PR head as data only, never installs or runs anything from
it, and reports a check named `Security gate` on the PR's head commit with one sticky comment listing the findings.
The job runs on a GitHub-hosted `ubuntu-latest` VM (the `CI_LABELS` repository variable; this repository has no
self-hosted runner).

Since 2 Dec 2026 GitHub blocks `pull_request_target` in public repositories unless an Actions event policy
allows it, and this workflow then ends in `startup_failure` with no jobs (#244). The repository's policy
"Allow pull_request_target for the Security gate" (Settings, Actions, Policies; id 26785) allows that event for
`.github/workflows/security.yml` only. It is an allow-list, so do not widen it to every workflow: that would
block their `push` and `pull_request` triggers.

- **Always, in seconds**, these block: a grant to `anon`/`authenticated`/`public`, `security definer` without
  `set search_path`, `disable row level security` or a `using (true)` policy in a migration;
  `pull_request_target`, `write-all`, a `uses:` not pinned to a commit SHA or `curl | sh` in a workflow, plus
  anything that could forge this check; a secret in the PR's commits (gitleaks); a new dependency with an install
  script; and a touched `"use server"` export that never calls `requireStaff()` or `requireAdmin()`.
- **A Server Action that is public on purpose** (the guest forms, the by-token pages, login and signup) carries
  `// security-gate: public-action <why>` on the line above its `export`. It is then reported, not blocked. A new
  one needs the same line.
- **When a sensitive path changes** (the list is in `security.yml`: auth, the Supabase clients, Server Actions,
  `/api`, the staff pages, `supabase/`, workflows, the native app, dependencies, scripts), AI reviewers read the
  change read-only against the threat model in the same file, and a high finding blocks. A reviewer is switched
  on by its secret (`CLAUDE_CODE_OAUTH_TOKEN` is the one this workflow passes); with none set, the check passes
  with "AI review skipped".
- **False positives:** for gitleaks, a `gitleaks:allow` comment on the flagged line.
- **Changing the gate:** a PR may change `security.yml` only by moving its two cicd SHAs together. Any other edit
  is blocked by the gate itself, so the owner makes it by hand (take `Security gate` out of the required checks,
  merge, put it back). Whether a merge requires the check is branch-protection configuration, like `check` above.

## Not yet done

- No automatic WhatsApp notification; the WhatsApp button still pre-fills a message staff send by hand.
- Impressum / Datenschutz exist but contain placeholders — fill in [`src/lib/legal.ts`](src/lib/legal.ts) and have the
  Datenschutzerklärung reviewed before going live.
- Contact details are hardcoded in [`src/lib/contact.ts`](src/lib/contact.ts).
- There is still no real food photography. The gallery holds the seeded SVG illustrations, so the landing page shows
  the bundled hero JPEG and no photo strip. This is the single highest-leverage thing left: the plumbing is done,
  it needs photos.
