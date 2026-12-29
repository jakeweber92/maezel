# Maezel: Technical Overview

How the app works, in the order a parent runs into each piece: open the app, sign in, see the
home screen, log a feed, and see the other phone update. Security notes are at the bottom.

**Stack:** Angular 22 (standalone components + signals) PWA → `@supabase/supabase-js` →
Supabase (hosted Postgres + Auth + Realtime). Hosted as a free Render **Static Site**. There is no
custom backend server. The browser talks to Supabase directly, and Postgres Row Level Security
(RLS) is the only thing standing between a request and the data.

```
 Phone (PWA, Angular)  ──HTTPS (REST/PostgREST)──▶  Supabase Postgres (RLS)
        │              ◀──WebSocket (Realtime)───          ▲
        │                                                  │
        └──── static files (HTML/JS/CSS) ◀── Render Static Site (no server code)
```

---

## 1. Loading the app (hosting, PWA, updates)

- **Hosting:** `render.yaml`
  - Render runs `npm ci && npm run build` and serves `dist/maezel/browser` as static files.
  - A rewrite rule `/* → /index.html` lets Angular routes (`/login`) survive a page refresh.
  - `Cache-Control: no-cache` on `index.html`, `ngsw-worker.js`, `ngsw.json`, so new deploys
    are picked up quickly. Hashed JS/CSS bundles (`outputHashing: all`) can be cached forever.
  - Every push to `main` auto-deploys.
- **Installable PWA:** `public/manifest.webmanifest`, `src/index.html`
  - `display: standalone`, theme colors, icons, plus Apple meta tags for iOS "Add to Home Screen".
- **Service worker:** `ngsw-config.json`, `src/app/app.config.ts`
  - Angular's `ngsw` precaches the app shell (`index.html`, JS, CSS) and lazy-caches images.
    The app *shell* opens offline, but **data does not** (Supabase calls aren't cached).
  - It's only enabled in production builds (`enabled: !isDevMode()`), registered after the app
    settles or 30 s.
- **Auto-update:** `src/app/app.ts`
  - On every return to the foreground (`visibilitychange`) it calls `SwUpdate.checkForUpdate()`.
  - When a new version finishes downloading (`VERSION_READY`) it **reloads the page right away**,
    so phones never stay on an old build.
- **Bootstrap:** `src/main.ts` → `App` (just a `<router-outlet>`). Routes in
  `src/app/app.routes.ts` are lazy-loaded:
  - `''` → `Home` (protected by `authGuard`, `inviteLinkGuard` and `householdMemberGuard`)
  - `'welcome'` → `Welcome` (`authGuard` and `needsHouseholdGuard`): create a household or join one
  - `'login'` → `Login` (protected by `guestGuard`, so signed-in users skip it)
  - `'sign-up'` → `SignUp` and `'verify-email'` → `VerifyEmail` (both `guestGuard`)
  - `'reset-password'` → `ResetPassword` (`guestGuard`: signed in, Profile's Change Password is used)
  - `'join/:inviteCode'` → `Join` (no guard): where an invite link lands
  - `'privacy'` → `PrivacyPolicy` and `'terms'` → `TermsOfUse` (`legal/`, no guard). The same two
    pages are pushed inside the Profile and open in a modal over sign-up (`isInModal`: Close
    instead of the back arrow, so the form keeps what's typed)
  - `'**'` → redirect to `''`

## 2. Login

### How sign-in works
- **UI:** `src/app/login/login.ts` / `login.html`, a Signal Form (`required` + `email` validators). A plain email + password form
  (`autocomplete="username"` / `"current-password"`, so password managers and iOS Keychain
  autofill work).
- **Call:** `AuthService.signIn()` (`src/app/core/auth.service.ts`) runs
  `supabase.auth.signInWithPassword({ email, password })`.
  - This POSTs to Supabase Auth (GoTrue) at `https://<project-ref>.supabase.co/auth/v1/token`.
  - Supabase checks the password against a **bcrypt hash** in its `auth.users` table and sends
    back a session: a short-lived **access token** (a JWT, 1 hour by default) and a
    **refresh token**.
- On success the app goes to `/`. On failure Supabase's error message is shown inline.
- **Sign-up, email confirmation and password reset** (`sign-up/`, `verify-email/`,
  `reset-password/`) use **6-digit codes** that Supabase emails and the user types into the app,
  not links: an iOS home-screen app doesn't share storage with Safari, where a link would open.
  - Sign-up (`auth.signUp`) → `/verify-email?email=…` → `verifyOtp({ type: 'email' })`, which
    signs the user in. "Resend Code" calls `auth.resend({ type: 'signup' })`.
  - Login shows a link to `/verify-email` when Supabase answers with the `email_not_confirmed`
    error code.
  - Reset, in three steps: `resetPasswordForEmail` sends the code → `verifyOtp({ type: 'recovery' })`
    signs the user in → `updateUser({ password })` → `/`.
  - Supabase doesn't reveal whether an email has an account, and the screens don't either.
  - Email, password (8+ characters, typed twice), code and name (up to 30 characters) rules live
    in `core/form-rules.ts`. Fields show their errors with Ionic's own `errorText`:
    `provideSignalFormsConfig` in `app.config.ts` gives inputs the `ng-touched` / `ng-invalid`
    classes, which Ionic copies to the `ion-*` ones it looks for. The email templates are `supabase/templates/*.html` (`config.toml`
    uses them on the local stack; paste them into the dashboard for production).
  - **Secure password change** is off (`secure_password_change` in `config.toml`, and off in the
    production dashboard): it refuses a change from a session older than 24 hours, and parents
    stay signed in for weeks. Require current password protects the change instead.
  - **Require current password** is on (`require_current_password` in `config.toml`; also turn
    on "Require current password when updating" in the production dashboard): Change Password
    sends the current password with the new one (`updateUser({ password, current_password })`)
    and Supabase checks it (`current_password_invalid` when wrong). A reset needs no current
    password: Supabase skips the check for a reset-code sign-in.
- **Households** (`welcome/`, `profile/household-page/`): a new account lands on `/welcome` and
  creates a household (`save_household`: your name and the babies) or joins one with an invite
  code (`accept_invite`). A member makes a code in Profile → Household (`save_household_invite`)
  and shares it, one link per person. Codes are 8 characters, single use and last 7 days. Making one
  leaves the others working, and an unused one can be deleted (`delete_household_invite`).
  Wrong codes all get the same error, and 10 in an hour lock that login out for the hour.
- **Invite links** (`join/`, `/join/<code>`): signed out, it offers Create Account or Sign In (the
  code is kept on the phone until it's used); signed in, `get_household_invite` says who sent it
  and whether this login is already in this or another household. A member reopening a link
  (even one used or expired) is told they're already in it, without it counting as a wrong try. If
  the details can't load (offline), the page says so with Try again.
- If `src/environments/environment.ts` still has placeholder values, the form is disabled and
  shows a "not configured" message (`SupabaseService.isConfigured`).

### Where the credentials and the database live
| Thing | Where | Notes |
|---|---|---|
| Parent passwords | Supabase `auth.users` (bcrypt hashes) | Managed by Supabase Auth. Never touches this repo or Render. |
| User accounts | Supabase Auth: sign-up in the app (`/sign-up`), confirmed by an emailed code | A new account must confirm its email address. |
| App data | Supabase Postgres, `public` schema | Schema in `supabase/migrations/` (starting with the baseline). |
| Supabase URL + publishable (anon) key | `src/environments/environment.ts` (prod), **committed**. `environment.development.ts` points at the local stack. | Public by design: it ships in every browser bundle. It only identifies the project. It doesn't grant data access by itself. |
| `service_role` / secret key | **Not in the repo** (correct) | Bypasses RLS. Must never end up in front-end code. |
| Parent display names | `household_members.display_name`, typed on the Welcome page when creating or joining a household | Seen only by the household's members. |

### How it remembers who is logged in
- `createClient(..., { auth: { persistSession: true, autoRefreshToken: true } })`
  - **persistSession:** supabase-js saves the session (access token + refresh token + user
    object) in **`localStorage`** under the key `sb-<project-ref>-auth-token`. It survives app
    restarts and phone reboots, so each parent signs in **once per phone**.
  - **autoRefreshToken:** before the 1-hour access token expires, supabase-js swaps the refresh
    token for a new pair. Supabase refresh tokens are single-use, rotated on each refresh, and
    by default **never expire**, so a phone stays signed in indefinitely.
- **Route guards** (`src/app/core/route-guards.ts`): `authGuard` / `guestGuard` call
  `supabase.auth.getSession()`, which reads `localStorage` (and refreshes if needed). No session
  means a redirect to `/login`. `householdMemberGuard` / `needsHouseholdGuard` send a login without
  a household to `/welcome`, and one with a household away from it.
- **Reactive session state:** `AuthService.session` is a signal updated from
  `onAuthStateChange`. The Profile's "Signed in as" reads from it.
- **Any sign-out:** `AuthService` listens for `SIGNED_OUT` (the Sign Out button, a refresh token
  revoked, or the user deleted in the dashboard) and sends the user to `/login`.
- **Sign-out button** (in the Profile, and on `/welcome`): only `AuthService.signOut()`. Leaving
  the home screen stops `LiveSyncService` (closes Realtime) and clears `HouseholdDataService` (the
  household and every feature) and `AccountSettingsService`, so no in-memory state is left behind. supabase-js v2's default sign-out scope is
  **global**, so signing out on one phone revokes that parent's refresh tokens on **all** their
  devices. Other devices keep working until their current access token expires (≤1 h), then get
  bounced to login.
- **Delete Account** (in the Profile, under Sign Out, and on `/welcome`): after a confirm,
  `AuthService.deleteAccount()` calls `delete_my_account()` (`security definer`), which deletes the
  caller's `auth.users` row. The Profile asks "This deletes your login and takes you out of your
  household. If you're its only member, the household and everything logged in it are deleted
  too. This can't be undone."; `/welcome` (no household yet) asks "This deletes your login. This
  can't be undone." It follows the save contract: it resolves `false` with the message in
  `AuthService.error`, shown under the button.
  That cascades to their membership, settings and invite-code attempts; their entries and invites
  stay, with `created_by` set to null (the timeline shows them without a name). If they were the
  last member, the household goes too (the last-member trigger). Then it signs out on this phone
  only (`scope: 'local'`), since the login is already gone.

### Authorization: who can see what (RLS)
Every request carries the user's JWT. Postgres reads `auth.uid()` from it and applies RLS policies.

- **Data model** (`supabase/migrations/`):
  ```
  auth.users ──< household_members >── households ──< children
      │                                      └────< timeline_entries ──── bottle_feeds    (one per bottle entry)
      │                                                    ├──── breastfeeds     (one per breastfeed entry)
      │                                                    ├──── diaper_changes  (one per diaper entry)
      │                                                    └──── sleeps          (one per sleep entry)
      └── account_settings (one row per login, created on the first change)
  ```
- `household_members(household_id, user_id, display_name)` links logins to a household.
  The `authenticated` role only gets `SELECT` on this table, so a logged-in user **can't add
  themselves** to a household. Rows are added only by the `security definer` functions
  `save_household` and `accept_invite`, and removed by `leave_household` or `delete_my_account`;
  the last member out deletes the household. One household per login (`unique (user_id)`).
- `household_invites` (members can read their own household's) and `invite_code_attempts` (no
  client access) back the invite codes.
- `my_household_ids()` is a `security definer` SQL function that returns the caller's household
  ids. Policies use it so they don't recurse through `household_members`' own RLS. Execute is
  revoked from `anon`/`public`.
- Policies, all `for all to authenticated`:
  - `households`, `children`, `timeline_entries`: `household_id in (select my_household_ids())` for
    both reads (`using`) and writes (`with check`).
  - `bottle_feeds`, `breastfeeds`, `diaper_changes`, `sleeps`: allowed only if their timeline entry belongs to one of your
    households.
- **Timeline entries** (migration `20261009150000_timeline_entries`): every entry is one row in
  `timeline_entries` (household, `kind`, baby, `happened_at`, a note's text, who logged it and when). A bottle,
  breastfeed, diaper or sleep entry is one baby's (`child_id`); a note has none. Its kind's own columns are in a
  table of their own, one row per entry: `bottle_feeds` (`oz`, `milk`) and `breastfeeds` (the
  stopwatch: `ended_at`, `paused_seconds`, `paused_since`; it starts at the entry's `happened_at`) and
  `diaper_changes` (`contents`: pee, poop or both; migration `20261019120000_diaper_changes`) and
  `sleeps` (`ended_at`, when they woke up, null while asleep; it starts at the entry's
  `happened_at`, when they fell asleep; migration `20261216120000_sleeps`). A note is one entry
  per baby it's for, its text in `note`, or one entry with no `child_id` for the whole household
  (migration `20261217120000_notes_for_babies`). New kinds (pumping, ...) get a new `kind` value and a table of their own. `kind` (`timeline_entry_kind`), `milk` and `diaper_contents` are Postgres enums.
- **Saving an entry with its kind's row is one database function**, so it's one transaction (both
  rows or neither): `save_bottles` (every baby's bottle, or none), `save_diaper_changes` (every
  baby's diaper change, or none), `save_breastfeed` (Start, or a
  feed logged after the fact), `finish_breastfeed` (Done & Save) and `save_sleeps(fell_asleep_at,
  child_ids, woke_up_at default null)` (every baby's sleep, or none; without `woke_up_at` they're
  still asleep) and `save_notes(household_id, happened_at, text, child_ids)` (the note for each
  baby, or once with no baby). Waking up is a plain update of `sleeps.ended_at`. They run as the signed-in
  parent (`security invoker`), so the policies above still apply inside them.
- **Generated types:** `src/app/database/database.types.ts` is generated from the schema by the
  Supabase CLI (`npx supabase gen types typescript --local --schema public`, run against a local
  stack with every migration applied; it reads the schema through Supabase's `postgres-meta`).
  Never edit it by hand: regenerate it after every migration. The client is
  `createClient<Database>`, so every query, insert and function call is checked against the
  schema. `database/database-rows.ts` holds every database object, built from `Tables<'…'>`: whole
  table rows, `Pick`s of some columns, and selects that embed child tables (`TimelineEntryRow` is
  `Tables<'timeline_entries'>` plus `bottle_feeds: BottleFeedRow | null` and so on). Queries are
  written inline in their `core/` service, and each result is annotated with its row type through
  `getDataOrThrow` (`database/supabase-result.ts`), whose `NoInfer` makes the compiler check the
  annotation against the type supabase-js reads off the select string. Column names in filters and
  sorts (`.order('happened_at')`) aren't checked. `core/models.ts` holds the app's own objects, built from those.
  - `household_members`: you can read the rows for your own households (the Household page lists
    the members by name).
  - `account_settings`: you can read and write only your own row (`user_id = auth.uid()`).
- The `anon` role (not logged in) has **no grants and no policies**, so it sees nothing.
- A login that isn't linked to a household gets zero rows, and the guards send it to `/welcome`.

## 3. Home screen (the shift handoff)

`src/app/home/home.ts` / `home.html` lays out three components in `home/`: `running-banner/`,
`baby-cards/` and `timeline/`, plus the Add sheet and the Profile. Answers "what happened
while I was asleep?"

- **Startup:** `ngOnInit` loads the household and its features (`HouseholdDataService.load()`, see
  §5) and the settings, and starts `LiveSyncService` (Realtime). When `Home` goes away it stops
  live sync and clears them.
- **Layout:** Ionic's page pieces: `ion-header` (app name and the Profile button: a
  person-circle icon from Ionicons), `ion-content` (scrolls),
  `ion-footer` ("+ Add", always at the bottom). **Pull down to refresh** reloads the
  household and the feeds (`ion-refresher`).
- **Errors** (a failed load or save, from the household, a feature or the settings:
  `HouseholdDataService.error`) show in a red toast at the top (`ion-toast`). Ionic always puts a
  toast above every modal, so it also shows over the add sheet and the Profile and its pages. OK,
  or 6 seconds, dismisses it and clears the error (`clearError()`). Offline at startup, the
  loading ends anyway: the screen shows what it has, with the toast; pull to refresh tries again.
- **Running banners** (`running-banner/`, one component given a title and its lines; `Home` works
  out the lines):
  - **Breastfeeding**, while any baby has a breastfeed going: one line per feeding child, e.g.
    `Baby A 12:03 ●` (● means that child's timer is running). Tapping it opens the Breast tab.
  - **Sleeping**, while any baby is asleep: one line per sleeping child, e.g. `Baby B 1h 31m`.
    Tapping it opens the Sleep tab.
  - With both going, both banners show, Breastfeeding first.
- **Baby cards** (`baby-cards/`): one per child, under their name. Under a small "Since last"
  caption, a table of Feed, Wet and Dirty, each with the time since in bold ("4h 8m", "2d 3h";
  ticks every second via `ClockService.nowMs`; a "both" change counts for Wet and Dirty), or
  "none". Then a sleep line from `SleepService`: "Asleep 40m ●" since they fell asleep, in the
  baby's color; "Awake 1h 5m" since they woke up; or "Sleep none". On a narrow card (three side by side) each label sits above its time
  (`@max-narrow-card:`, defined once in `src/styles.css`). Exact times and amounts are left to the
  timeline under the cards. Each parent picks
  which of the four their cards show (Profile → Baby cards); with none picked, there are no
  cards.
- **"Since you last checked"** (`LastSeenService`, `src/app/home/last-seen.service.ts`):
  - Each **device** stores a timestamp in `localStorage` (`maezel.lastSeen`). It's written when
    the app is hidden/closed (`visibilitychange`, `pagehide`) and when it opens.
  - `previousVisitAt` is the value from *before* this visit. An entry counts as "new" if its `happened_at`
    **or** its `created_at` is after the baseline, so back-dated entries the other parent just
    logged still get highlighted.
  - On the first visit on a device there's no baseline: the timeline is one list, without the
    "Since you last checked" and "Earlier" headers.
- **Earlier:** everything else, newest first.
- **Infinite scroll** (`ion-infinite-scroll` at the bottom of the timeline): the timeline starts
  with the newest 30 entries (`PAGE_SIZE`). Scrolling near the bottom shows a spinner and loads
  the next 30 older ones under them (`TimelineService.loadMoreEntries()`); once the oldest entry
  has loaded (`hasMoreEntries` false) it turns off.
  - Pages are by position (`.range()`), sorted by `happened_at` then `id`, so entries saved at the
    same time (both babies' bottles) always come in the same order. Each query also asks for the
    total (`{ count: 'exact' }`, returned with the rows), and there are more while fewer rows than
    that have loaded.
  - A reload (after a save, or live sync) loads as many pages as are loaded (`loadedPageCount`).
    Pull to refresh starts over from the newest page (`clearOlderPages()`). A page that lands
    while a reload is on its way is kept, and the list reloads over every page.
  - Known glitch: an entry saved just before a "load more" shifts every position by one, so the new
    page's first row can repeat the last one already shown until the next reload.
- **Day headings:** both lists are grouped by calendar day under a heading in the browser's locale:
  "Today", otherwise e.g. "Tuesday, March 5, 2026" (`formatDayHeading` in `core/time.ts`).
- **Entry rows** (`timeline/timeline-entry.html`): laid out as time | rail | text. Each baby's
  feed, diaper or sleep is its own entry, but entries of the same kind in the same minute share
  one line (`groupSameMinuteLines` in `timeline.ts`; sleeps also need both falling asleep or both
  waking up), so twins fed together show as one line. The rail is a vertical line down the day with
  a dot per line, in the line's babies' colors (split in equal slices for several), hollow for a
  note or falling asleep (grey for a household note). The time and the dot sit in the middle of the
  line's text. The text is a row per baby, "Baby A: 3 oz formula" (the name in the baby's color),
  and a muted detail after it when there's one ("Woke up · slept 1h 24m") (`BabyLines`). The timeline
  doesn't show who logged an entry (`created_by` is still saved). A note shows the babies it's
  for, then the note in italics. A gap of an hour or more since the line above shows as "~2 hours"
  in the time column, on a dashed stretch of the rail.
  - **Sleeps** show as two lines: "Baby A: Fell asleep" (a hollow dot) at its start, and
    "Baby A: Woke up · slept 1h 40m" at its end. How long a sleep has been going
    is on the Sleeping banner and the baby card. A wake-up counts as new in "Since you last
    checked". Deleting either line deletes the sleep. Within a minute, a Woke up line sorts below
    every other kind and a Fell asleep line above them (`compareNewestFirst`): a feed at the minute
    they woke up came after it, and one at the minute they fell asleep came before. The time wheels
    save whole minutes and End Sleep saves the second, so going by seconds would get it backwards.
  - **Sleep lanes:** a thin column per baby beside the rail, filled while that baby was asleep.
    They're drawn only when the loaded entries include a sleep. Going up from the oldest line
    (`addSleepLanes`), a baby's lane fills from their Fell asleep line to their Woke up line, or up
    to now while the sleep is going, so it starts and ends exactly at those dots, whatever else
    happened in the same minute. Gap lines and day headings carry the lanes and the rail too
    (`rail-stretch.ts`), so a night's sleep runs straight through "Yesterday". A gap line adds
    "· both asleep" when every baby was asleep across it.
  - **Rows by kind** (`timeline/timeline.model.ts`): `TimelineRow` is a union of one interface per
    kind (`NoteTimelineRow`, `BottleFeedTimelineRow`, `BreastfeedTimelineRow`,
    `DiaperChangeTimelineRow`, `SleepTimelineRow`), each extending `TimelineRowBase` and narrowing
    its `kind`. Checking `kind` tells TypeScript which one a row is. A line's `babies` holds one item
    per baby, in household order: the entry's `id` (for Delete), the baby, and its kind's details.
    The entry (`timeline-entry`) is the frame every kind shares: time, rail, gap and swipe to
    Delete. Its text is a row per baby (`getBabyLines` in `timeline-entry.ts`, drawn by
    `BabyLines`), or for a note, `note-entry-body.ts`. A new kind (e.g. pumping) is
    a new interface and a case in `toTimelineRow` and `getBabyLines`, and their exhaustive `switch`es
    won't compile until it's handled.
- **Delete:** swipe a line left (Ionic's `ion-item-sliding`) to show its Delete, then confirm
  ("Delete Baby A and Baby B's bottles at 6:48 AM?"). It deletes every entry on the line
  (`deleteTimelineEntries`), which cascades to their bottle, breastfeed, diaper or sleep rows.
- **Profile** (`src/app/profile/`, opened by the header's Profile button): a full-screen
  `ion-modal` whose root is an `ion-nav`, like a phone's Settings. Every section is an
  `ion-list-header` over an inset list; a row is either a control that saves on change or a door
  (`detail`) that pushes a page with a stock `ion-back-button`. There's no Save or Cancel.
  `profile-page/` (× to close): Appearance (`appearance-setting/`: an `ion-select`, System / Light /
  Dark), Baby cards (`baby-card-settings/`: a switch each for Last feed, Last wet diaper, Last
  dirty diaper and Sleep), Household ›, Privacy Policy › and Terms of Use › (the `legal/` pages, pushed), and
  Account: who's signed in, Change Password › (`change-password-page/`, pushed: the current
  password, then the new one twice; a wrong current password shows under its field, and Save goes
  back to the Profile), Sign Out and Delete Account. A setting whose save fails switches back.
- **Household** (`household-page/`, pushed from the Profile):
  - Babies: one list each. A name saves when the field is left or on Enter
    (`saveChildNamesAndColors`; blank says "Enter a name", and a failed save shows under the
    field, keeping what was typed), a color when it's tapped, and Remove after a confirm
    (`deleteBaby`, which also deletes that baby's entries). Add a Baby saves the next "Baby C" in
    the next color straight away (`saveBaby`), up to `MAXIMUM_BABIES` (4). The form is a
    `linkedSignal` of the service's children. Records reference the child's id, never the name,
    so renaming doesn't affect history.
  - Members by name, `household-invite/` (make, share and delete invite links), and Leave Household
    (`leave_household` after a confirm; the last member out deletes the household), which goes
    to `/welcome`.
- **Child colors** (`getChildColors` / `getChildColorName` in `core/child-display.ts`):
  `children.color` is a color name (`blue`, `pink`, `gold`, `peach`, `lavender`; the older `amber`
  means gold) or a hex value, exposed as CSS vars `--c` / `--c-soft` from `--child-<name>` in the
  theme. A child with no color gets one by position. Up to four children (`MAXIMUM_BABIES`): their
  cards sit side by side for two or three and two by two for four (`ChildCardGrid`).
- **Appearance** (`AccountSettingsService`, `core/account-settings.service.ts`): each parent's
  System / Light / Dark, saved to `account_settings` so it follows them to any phone. Dark mode is
  the `ion-palette-dark` class on `<html>` (Ionic's class-based dark palette): an inline script in
  `index.html` sets it from the phone's mode for the first frame, then the service keeps it in step
  with the setting and the phone. The Baby cards switches (`babyCardSettings`, the
  `shows_last_…_on_cards` and `shows_sleep_on_cards` columns, all on by default) are saved the same way.

## 4. Logging a feed, diaper, sleep or note (the "+ Add" sheet)

`src/app/add-sheet/add-sheet.ts`: a bottom sheet (Ionic's `ion-modal`) with the
**Bottle | Breast | Diaper | Sleep | Note** tabs and a × in its toolbar. Closes on ×, a swipe down, Escape or a tap
outside. It stays open when a save fails (the error shows in the toast).

- **Time inputs** (`parseTimeInput` in `core/time.ts`): you pick a clock time (HH:MM). If that's more
  than 5 minutes in the future it's taken to mean **yesterday** (e.g. 23:50 entered at 00:10).

### Bottle (`add-sheet/bottle-form/`)
- All children side by side with one shared time (date-and-time wheels, up to 7 days back). Each
  child has Formula / Breast milk and the amount: tap it for the "How much" wheel (whole ounces),
  or use − / + on either side for half ounces. Up to 10 oz (`MAX_BOTTLE_OZ` in the form schema).
- With several babies, each has an on/off switch, and they all start off (Save says "Include at
  least one baby" until one is on). An only child has no switch: they're always included.
- Each child is pre-filled with their **last bottle's milk and amount** (breast milk, 3 oz before
  their first).
- No note boxes on the Bottle, Breast and Diaper tabs (they took too much room); a note goes on the
  Note tab.
- Save (`TimelineService.saveBottles`, the database's `save_bottles`): each included baby is their
  own entry (the shared time) with their `bottle_feeds` row, all in one transaction:
  every baby or none, so Save can be tapped again without duplicates.

### Diaper (`add-sheet/diaper-form/`)
- Laid out like Bottle: one shared time, a card per child with its on/off switch (several babies
  start off; an only child has none) and Wet / Dirty / Both, with nothing picked: an included
  baby needs one ("Pick Wet, Dirty or Both").
- Every add-sheet form shows why Save can't be pressed yet the same way: the form's first error
  (`errorSummary()[0]`), in one line above the button (`SaveBar`'s `message`).
- Save (`TimelineService.saveDiaperChanges`, the database's `save_diaper_changes`): each included
  baby is their own entry with their `diaper_changes` row, all in one transaction.

### Breast: Timer (`add-sheet/breast-timer-form/`) and Past feed (`add-sheet/past-feed-form/`)
- The Breast tab has two tabs of its own (`timer-or-past-tabs/`): **Active Timer**, the live stopwatches
  described here, and **Past feed** (below), for a feed that already happened. Active Timer shows first.
- One independent stopwatch per child, plus a "Start Both / Pause Both" shortcut.
- **State lives in the database, not the phone:**
  - Each baby's breastfeed is their own timeline entry: Start (`save_breastfeed`) creates it, with
    its `breastfeeds` row, going (`ended_at` null). The babies are on one screen, but nothing ties
    their entries together.
  - It's the same record whether the feed is timed or logged after the fact: the entry's `happened_at` (the
    start), and the row's `ended_at` (`null` while the feed is going), `paused_seconds` (time spent
    paused) and `paused_since` (set while paused). Timestamps, not a duration: each edit changes the
    one moment that actually changed. Its minutes aren't stored: they're worked out from these.
  - Pause sets `paused_since`. Resume adds the time since then to `paused_seconds` and clears it.
    Done & Save sets `ended_at` (`finish_breastfeed`).
  - The stopwatch shows (`ended_at`, or `paused_since`, or now) − `happened_at` − `paused_seconds`,
    computed on the client every second (`getBreastfeedElapsedMs`). Only a running one uses "now",
    so a paused or finished feed reads exactly the same on both phones.
  - So the timer keeps going when the app is closed, and **both phones see it live**.
- A partial unique index `breastfeeds_one_going_per_child` (on `breastfeeds.child_id`, where
  `ended_at` isn't set) allows **at most one breastfeed going per baby**. `breastfeeds` repeats the
  entry's `child_id` for this (a two-column key keeps them the same). If both phones press Start
  for the same baby at once, the second `save_breastfeed` fails with Postgres error `23505` and
  saves nothing; that phone's reload then shows the other phone's (`BreastfeedService.startStopwatch`),
  so the baby is started either way.
- Timestamps use the time of the **tap**, not the time the network call finishes.
- **Fixing the time or the start.** Each is fixed on its own:
  - **The time window** is now − start. It's split into the time counted (the stopwatch) and the
    time paused: counted = time window − paused. A pause still going counts as paused.
  - **Tap the time** in the orb: "How long" (`ScrollPicker`), one row per minute up to the time
    window. `setStopwatchMinutes` keeps `started_at` and saves paused = time window − minutes
    (paused can't go below zero, hence the wheel's limit). E.g. paused for 5 minutes while the baby
    fed after all: add the 5 minutes and they come out of the pause. A fix made while paused folds
    the pause so far into `paused_seconds` and restarts `paused_since` from now, so it stays paused.
  - "Started" sits above the orb.
  - **Where it lives:** a started baby's stopwatch is their running breastfeed in
    `BreastfeedService` (the database's, live from either phone); the card shows (paused since, or
    now) − start − paused seconds, worked out every second. The Timer form
    (`BreastTimerFormModel`) holds only what's typed on this phone and not saved yet: per baby, the
    start and how long picked before Start. Start uses up the picks and clears them.
  - **Before Start** (never started), the start and how long are a draft in the form on this phone
    (gone when the sheet closes). Nothing is saved. A start picked while how long is still 0:00
    fills it in with the time since that start (e.g. a start 10 minutes ago reads 10:00);
    otherwise neither moves the other. The form's schema
    holds the rules: at most 120 minutes, and it can't end in the future
    (`getMaxBreastfeedMinutes`, also the How long wheel's end), and there has to be something to
    save (a started stopwatch, or minutes picked), which is what turns Done & Save on. The row reads "Started Set time ▾" until a start is picked; the
    time reads the minutes picked, or 0:00.
    - Started goes back 7 days (the `DateTimePicker` default), up to now minus the minutes picked.
      How long goes up to 120, or the time since the picked start. The feed can't end after now.
    - **Done & Save** saves the draft straight as that baby's finished entry: from the start (or
      now minus the minutes, with no start picked) for the minutes (`saveUnsavedBreastfeed`).
      E.g. 20 minutes, then a start 8 hours ago (either order).
    - **Start** never jumps the time: it carries on from what's shown (the minutes picked, or
      0:00). A picked start is kept and the gap from it to now is saved as paused; with no start
      picked, it starts the minutes before now (`startStopwatch`). Start Both does the
      same for everyone.
  - **Tap "Started 3:12 PM ▾"** once started: date-and-time wheels, from 120 minutes before the
    latest start up to the latest start (start + the time so far, where the stopwatch
    would read 0:00). So moving the start can't make the time longer than the limit.
    `setStopwatchStartTime` saves only `started_at`: the paused time stays, so the time follows the
    start. E.g. 15:00 with 5 minutes paused; move the start 10 minutes earlier and it reads 25:00,
    still with 5 minutes paused.
  - The paused time itself isn't shown: the card shows the time counted and the start.
  The end is never moved. Not the phone's time picker: on Android that's a big clock dialog.
- **The × on a started card** throws that baby's running breastfeed away (e.g. Start tapped on the
  wrong baby; `deleteBreastfeedForChild` deletes their entry). The other babies go on.
- **A stopwatch left running** is fixed in place: tap the time and pick how long.
- **Limit: 120 minutes per baby** (`MAX_BREASTFEED_MINUTES` in `breastfeed.service.ts`). Longer is a
  mistake (a stopwatch left running, a start on the wrong day). Every wheel only offers values within
  it (the minutes wheels end at 120; a started stopwatch's Started wheel covers 2 hours before its latest start). The saves
  check again as a guard: Done & Save won't save while any baby
  is over (e.g. a timer left running all night); the line above it says which,
  and to fix the time or the start.
- The time sits in a soft disc in the baby's muted color (`StopwatchOrb`, at most 112px), which
  slowly breathes while the stopwatch runs. With four babies (two by two) there's no disc, just the
  time. There's no progress graphic: the numbers say how long. On a narrow card the "Started"
  caption is hidden (screen readers still hear it).
- **Done & Save** (`saveFinishedBreastfeeds`): saves every baby in one tap, each as their own entry
  (`finishBreastfeed`, the database's `finish_breastfeed`): their feed ends (`ended_at` = when they
  were paused, or now if still running), and `created_by` = the parent who pressed
  it (the entry is logged by whoever saved it, not whoever started the stopwatch). A baby with under
  half a minute is thrown away instead.
- **Discard** (under the cards): "Discard this feed?", then deletes every baby's running entry
  (cascades their breastfeeds rows) and closes the sheet (`BreastTimerForm.breastfeedDiscarded`).
- **A baby's ×:** "Remove {name}'s timer?", then deletes just that baby's running entry. The sheet
  stays open.
- **Two phones:** if the other phone saves or discards the feeds, an open sheet here stays open and
  its stopwatches go back to Start (the saved entries show in the timeline).

### Sleep: Timer (`add-sheet/sleep-form/`) and Past sleep (`add-sheet/past-sleep-form/`)
- The Sleep tab has two tabs of its own (`timer-or-past-tabs/`): **Active Timer**, for a sleep going now, and
  **Past sleep** (below), for one that already happened. Active Timer shows first.
- A sleep is a timeline entry (`happened_at` = fell asleep) with a `sleeps` row (`ended_at` = woke
  up, null while asleep).
- **Active Timer** is live controls: every button saves as it's tapped, and there's no Save bar.
  - An awake baby's card: Fell asleep "Now ▾" and **Start Sleep**, which starts the sleep at the
    picked time, or now (`SleepService.saveSleeps`, the database's `save_sleeps`).
  - An asleep baby's card: Fell asleep (a new pick moves the start right away,
    `setSleepStartTime`), Woke up "Now ▾" and **End Sleep**, which ends it at the picked time or
    now (`setSleepsEndedAt`). The × throws the sleep away.
  - With two or more awake, a shared Fell asleep row and its Start button; with two or more
    asleep, a shared Woke up row and its End button. With two babies, it's Start Both / End Both
    under the row, as the Breast timer's Start Both is; with more, the button names the babies it
    does ("Start Baby A and Baby C"), beside the time.
  - Validation: a new sleep can't start before the baby's last sleep ended ("Overlaps an existing
    sleep"); a sleep ends in a later minute than it started, so ending now waits a minute and a
    picked Woke up must be after Fell asleep. The card's button is off while it has a problem.
- A partial unique index `sleeps_one_going_per_child` allows **at most one sleep going per baby**
  (`sleeps` repeats the entry's `child_id` for it, like `breastfeeds`). If both phones put the
  same baby to sleep at once, the second `save_sleeps` fails with `23505`, which is taken as done.

### Past feed and Past sleep (`add-sheet/past-feed-form/`, `add-sheet/past-sleep-form/`)
- For something that already happened, e.g. in the night, also while a timer is going. Plain
  forms like Bottle: a card per baby with an include switch (each starts off), shared rows above
  the cards for several babies (Started and How long; Fell asleep and Woke up), and "Save
  Selected". Every time is required.
- Validation: a feed or sleep can't overlap any other of the baby's, going or finished ("Overlaps
  an existing feed / sleep"), leaving out the ones being edited. It's asked of the database
  (`getOverlappingSleepIds`, `getOverlappingBreastfeedIds`) once the card's own rules pass, by
  `applyNoOverlapRule` in `core/form-rules.ts` (Signal Forms' `validateAsync`), since the app only
  has the timeline's loaded pages; Save waits while it's being asked. A sleep's Woke up is after
  its Fell asleep; a feed is at most 120 minutes and ends by now.
- Save: `BreastfeedService.savePastBreastfeeds` (each a finished `save_breastfeed`), or
  `SleepService.saveSleeps` with both times.

### Editing (tap a timeline line)
- Tapping a line opens the sheet on its entries (`SheetContent` in `add-sheet.model.ts`): every
  baby on that line, the same grouping as its dot, under a title ("Edit bottle") instead of the
  tabs. A bottle, diaper or note opens its own form; a finished feed or sleep opens Past feed or
  Past sleep; a sleep still going opens the Sleep tab's Active Timer.
- Each form fills itself in from the saved entries once, when it opens (`create…Model` in its
  model file), so a reload doesn't undo what's been changed. Save updates them (`setBottles`,
  `setDiaperChanges`, `setNotes`, `setSleeps`, `setFinishedBreastfeeds`): plain updates, which
  the household rules allow. A note whose babies change is saved again for them, and the old
  entries are deleted.
- Above the form, muted at the top right, `EditedEntryHistory` shows "Added by" and, once edited,
  "Last edited by", each with its time. Under it, `DeleteEntryButton` is a red Delete Entry that
  asks first and deletes every entry on the line. Each edit sets `edited_at` and `edited_by` on its entries
  (`TimelineService.setEditedEntryTime`, and `setNotes`); running timers and finishing a feed or
  sleep aren't edits. A note whose babies change is saved again, so it reads as added by whoever
  changed them.
- The forms with include switches say "Save Selected"; one baby, or an edit, says "Save". "Include
  at least one baby" is one shared rule (`applyIncludedBabyRules` in `core/form-rules.ts`).

### Note (`add-sheet/note-form/`)
- A timestamped free-text note with no feed (e.g. "woke at 2am, soothed"). With several babies, a
  checkbox per baby (`ion-checkbox`) says who it's for; none checked, it's for the household.
  Stored by `save_notes`: a `timeline_entries` row with `kind='note'` per checked baby, or one
  with no `child_id`. On the timeline, the same note for several babies is one line (same minute,
  same text): "Baby A · Baby B", then the note.

## 5. Keeping both phones in sync (data layer)

The data layer is the feature services in `src/app/core/`, over the Supabase plumbing in
`src/app/database/` (the client, the generated types, the rows and `LiveSyncService`). All of it is
app-wide (`providedIn: 'root'`):

| Service | What it does |
|---|---|
| `HouseholdService` | The household feature: which household this login belongs to, its children, its parents' names and its open invites. Holds that state in signals, loads it, renames children, creates or joins a household, and makes and deletes invites. |
| `TimelineService` | The timeline: the finished entries (bottles, breastfeeds, diapers, sleeps and notes). Holds them in signals, loads them, saves bottles (one entry per baby) and notes (with their babies), and deletes entries. Reads the household and children from `HouseholdService`. |
| `SleepService` | Each baby's newest sleep, going (asleep) or finished (awake since it ended), loaded live for the baby cards and the Sleep tab. Saves sleeps, wakes babies up and fixes when they fell asleep (then asks `TimelineService` to reload). |
| `BreastfeedService` | The breastfeeds still going (the Breast tab's stopwatches, one entry per baby): holds them in a signal, loads them, and does every stopwatch action, fix and Done & Save (then asks `TimelineService` to reload). Also the stopwatch math (`getBreastfeedElapsedMs`, `getMaxBreastfeedMinutes`, `MAX_BREASTFEED_MINUTES`). |
| `HouseholdDataService` | The household and every feature together: loads them in order, clears them, and sums up their loading and errors. |
| `LiveSyncService`, `ClockService` | Live sync (when to reload: Realtime, and on return) and the 1-second clock, used by every feature. |

One class per feature: each holds its state, loading, saves and Supabase calls. Because they're
global, their state outlives the home screen, so `Home` clears them when it goes away (sign-out).
Future features (pumping, ...) get their own service next to `TimelineService`.

- **Load:**
  1. `HouseholdService.load()`: the first household visible to this login (RLS filters it; in v1
     that's always one), then its `children` (ordered by slot). Member display names load after
     that (non-fatal if that fails).
  2. In parallel: `TimelineService.load()`, the newest page of timeline entries (see Infinite
     scroll) with their `bottle_feeds` / `breastfeeds` / `diaper_changes` / `sleeps` row embedded (PostgREST
     embedded select; the ones still going are left out) plus each baby's latest finished feed,
     latest bottle, latest pee and latest poop (their own small queries, so the baby cards and the
     bottle pre-fill don't depend on how
     far the timeline has scrolled), `BreastfeedService.load()`, the breastfeeds still going (`ended_at` null), and
     `SleepService.load()`, each baby's newest sleep.
     They need the household id, so with no household loaded (it failed, e.g. offline) they load
     nothing and just end `isLoading`. Every feature service's `load()` starts that way.
  - **`HouseholdDataService`** (`core/household-data.service.ts`) is the one place that knows this
    order: `load()` runs the household, then every feature at once. Home's startup and pull to
    refresh and `LiveSyncService`'s reloads all call it, and it also clears them all and sums up
    their `isLoading` and `error`. A new feature (pumping, ...) is one line in its `features`
    list, and its service implements `HouseholdFeature`.
  - Each service has a sequence counter (`latestLoadId`) that throws away out-of-order responses, so
    an older slow load can't overwrite a newer one.
- **Realtime** (`LiveSyncService`): one channel, `maezel-db`, subscribes to `postgres_changes` (all
  events) on `households`, `household_members`, `children`, `timeline_entries`, `bottle_feeds`, `breastfeeds`, `diaper_changes`, `sleeps`. Any change
  triggers a **debounced full reload** (250 ms) through `HouseholdDataService.load()`. LiveSync only
  decides when to reload, never what: a new feature's table goes in `REALTIME_TABLES`, and its
  service in `HouseholdDataService`. The app doesn't apply diffs.
  It just refetches, which is simple and always correct at this data size. Supabase Realtime
  enforces RLS, so you only get events for your own household.
- **Catch-up:** it also reloads on Realtime (re)subscribe and whenever the app returns to the
  foreground, which covers changes missed while the phone was asleep or offline.
- **Writes:** every save goes through `runSave()` (`core/run-save.ts`), which sets the service's
  `isSaving`, clears its `error`, runs the write and **always reloads** that service. Saves
  never throw: they resolve `true`, or `false` with the message in the service's `error`, so the
  sheet stays open. `isSaving` stays on until the reload has landed, and the Breast tab's buttons
  and time pickers are disabled while it's on, so nothing acts on a stale copy.
- **Who logged it:** `timeline_entries.created_by` defaults to `auth.uid()` in the database when an entry
  is created. The one exception is a stopwatch breastfeed: Done & Save sets `created_by` to the
  parent who pressed it, since the running feed was created by whoever started it. It shows when
  an entry is opened to edit, with `edited_by` / `edited_at` for the last edit.
- **Clock:** `ClockService.nowMs` is a 1-second interval signal that drives the "ago" labels,
  stopwatches and the date headings.
- **Offline:** no offline write queue. Writes fail without signal (see `TODO(offline)`).

## 6. Development & configuration

- `npm install`, then `npx supabase start` (the local stack), then `npx ng serve` →
  http://localhost:4200 (service worker off in dev). `ng serve` uses the local stack, never
  production. Sign in as a seeded test parent: `parent-a@example.com` / `password123`.
- Angular 22, TypeScript 6.0. Node: `^22.22.3 || ^24.15 || >=26` (the project and Render use 24).
- DB changes go through the Supabase CLI (`npm` devDependency, run with `npx supabase`):
  `npx supabase migration new <name>` → test on the local stack (`npx supabase start` / `db reset`,
  Docker, seeded by `supabase/seed.sql`) → `npx supabase db push` to production.
  `supabase/config.toml` configures the local stack only. The first migration is the baseline: the
  production schema as it was when the CLI took over (it replaced the old hand-run SQL files).
- **Tests:** end-to-end only, with Playwright (`e2e/`, `playwright.config.ts`). Every feature and its
  tests are listed in `FEATURES.md`. `npm run e2e` (or `npm run e2e:ui` to watch) runs every test on
  an iPhone (WebKit) and an Android (Chromium) profile. **Every run gets its own local Supabase
  stack and its own app server**, so runs in different worktrees, or two at once, never share a
  database or wait for each other (there's no lock), and none touch the dev stack (54321) you use
  with `ng serve`, nor production:
  - **Ports:** `e2e/support/test-stack.ts` picks a free block of 10 ports between 56000 and 64999
    (e.g. 62200-62209) when Playwright reads its config, and hands it to the worker processes in
    `MAEZEL_E2E_FIRST_PORT`. The stack's API is on the block's first port + 1 (e.g. 62201), the app
    (`ng serve --configuration e2e`) on the first port + 5. `environment.e2e.ts` finds the API
    from the page's own port (minus 4), so one build serves any run.
  - **The stack:** `e2e/global-setup.ts` copies the template `e2e/supabase-stack/supabase/config.toml`
    (ports 55320-55329) into `e2e/.stacks/maezel-e2e-<first port>/` (gitignored) with its own
    project id and ports, links `supabase/migrations` and `supabase/seed.sql`, and runs
    `npx supabase start` (about 30s; containers the tests don't use, like Studio and storage, are
    left out). A fresh stack is the seed exactly, so there's no reset. When the run ends (in UI
    mode, when the UI closes) it runs `npx supabase stop --no-backup` and deletes the folder.
  - **Keep a stack** to look at its data: `MAEZEL_E2E_KEEP_STACK=1 npm run e2e` (it prints its
    API address and how to stop it).
  - **Clean up** stacks left by killed runs: `ls e2e/.stacks`, then for each
    `npx supabase stop --no-backup --workdir e2e/.stacks/<name>` and delete the folder. Their
    containers are named `supabase_*_maezel-e2e-<first port>` (`docker ps -a`).
  - The old shared e2e stack (project `maezel-e2e`, API 55321) isn't used any more; stop it once
    with `npx supabase stop --no-backup --workdir e2e/supabase-stack`.
  - Each test starts from an empty timeline. No unit tests (spec schematics are turned off in
  `angular.json`). Prettier is configured.

### Project structure and conventions

```
src/app/
  app.ts, app.config.ts, app.routes.ts, keyboard.service.ts   the app's setup
  database/        talking to Supabase: SupabaseService (the client), database.types.ts (generated),
                   database-rows.ts (Row types and selects), supabase-result.ts, LiveSyncService (realtime)
  core/            one service per feature (AuthService, HouseholdService, TimelineService,
                   BreastfeedService, SleepService, AccountSettingsService), HouseholdDataService (the load order),
                   ClockService, the save contract and error messages (run-save.ts),
                   app objects (models.ts), the route guards (route-guards.ts) and pure helpers (time.ts, child-display.ts)
  shared/controls/ reusable controls, drawn by Ionic: TabSwitcher (switching views, not
                   a form control), ChoiceChips, AmountPicker,
                   ScrollPicker, DateTimePicker, PickerSheet (the slide-up sheet the pickers use)
src/styles.css           the one global stylesheet: Tailwind, Ionic's CSS, the theme, page/muted/error
src/theme/variables.css  every color: app tokens, Ionic's colors, the custom Ionic color "child"
  shared/child-card-grid/  lays out one card per child (side by side for 2 or 3, two by two for 4)
  shared/save-bar/ the add sheet's final action (Save, Done & Save): large, in a toolbar at the bottom
  shared/baby-name-and-color/ one baby's name, color and × in a form (/welcome)
  login/           login page + login.model.ts; sign-up/, verify-email/, reset-password/ alike
  welcome/         create a household or join one (create-household-form/, join-household-form/, display-name-field/)
  legal/           the Privacy Policy and Terms of Use pages (routed, pushed in the Profile, or in a modal) + legal.model.ts
  join/            where an invite link lands
  home/            home page + one folder per section (running-banner, baby-cards, ...) + LastSeenService
  profile/         the Profile modal + its pages (profile-page, household-page, change-password-page) and sections (appearance-setting, baby-card-settings, household-invite)
  add-sheet/       the Add sheet + one folder per form (bottle-form, breast-timer-form, past-feed-form, ...) and the Breast and Sleep tabs' own Timer | Past tabs (timer-or-past-tabs)
```

- **A file one screen uses lives in that screen's folder** (`LastSeenService` in `home/`). What several screens use goes in `core/`, `database/` or `shared/`.

- **One folder per feature.** It holds the component(s), their template, and a
  `<feature>.model.ts` with the feature's interfaces. Domain types shared across features stay in
  `core/models.ts`.
- **Forms use Signal Forms** (`@angular/forms/signals`, stable since Angular 22):
  - a `model` signal holding plain data, wrapped with `form(model, schema, { submission: { action } })`
  - validation rules in the schema (`required`, `email`, `maxLength`, `validate(...)`)
  - `<form [formRoot]>` + a `type="submit"` button, disabled on `form().invalid()` / `form().submitting()`
  - native inputs bind with `[formField]`
- **Ionic draws the controls** (`@ionic/angular` 9, imported per component, e.g.
  `@ionic/angular/ion-toggle`, so each screen only loads what it uses). Ionic picks iPhone style on
  iPhones and Android style on Android. **Don't restyle Ionic to look like something else**: let it
  look native, and adjust the app's layout around it. Our wrappers in `shared/controls/` keep the
  app's API (inputs, outputs, `[formField]`) and only decide which Ionic pieces to use.
- **Ionic's page structure:** `App` is `<ion-app>`; each routed screen's host has the `ion-page`
  class and lays out `ion-header` / `ion-content` / `ion-footer`. Safe areas (notch, home bar) are
  handled by those, so the app doesn't add `env(safe-area-inset-*)` except in the add sheet's
  `SaveBar` and `PickerSheet`. Sheets are `ion-modal`s, "Are you sure?" is `ConfirmDialog`
  (`ion-alert`), errors are an `ion-toast`.
- **Screens are built from Ionic's components, used as they come**, so the app looks like a
  standard iPhone app on iPhones and a standard Android (Material) app on Android. Ionic decides the
  fonts, sizes, spacing and corners; the app doesn't:
  - rows are `ion-list` (`[inset]="true"` for a group of rows on the page background, as in
    Settings) with `ion-item` / `ion-label`, and `ion-note` for secondary text (the time of an
    entry);
  - section headings are `ion-list-header` ("Since you last checked", "Appearance"), and headings
    inside a list are `ion-item-divider` (the timeline's days);
  - cards are `ion-card` with `ion-card-header` / `ion-card-title` / `ion-card-subtitle` /
    `ion-card-content` (title before subtitle, as Ionic writes it: iPhones show the subtitle above);
  - the screen's header and bottom action are `ion-toolbar`s; buttons are `ion-button` with Ionic's
    own `fill`, `size` and `expand`;
  - room around a piece that has no margins of its own uses Ionic's padding classes
    (`ion-padding`, `ion-margin-horizontal`, ...), not Tailwind spacing.
- **Tailwind is only for layout and the theme's colors** (v4, set up by `ng add tailwindcss`:
  `.postcssrc.json` + `src/styles.css`): the odd grid or flex (e.g. two cards side by side, the spare
  space that keeps Save at the bottom), on Tailwind's own scale, and the theme's colors
  (`text-ink`, `border-child`, `bg-child`, ...); Tailwind's own palette is turned off. No custom
  padding, font sizes, weights, letter-spacing or uppercase on top of Ionic's. The few kept
  exceptions say why in a comment (the baby's colored top bar, dot and ring, the stopwatch's and
  amount's big digits). No arbitrary values (`p-[13px]`) unless nothing else can say it (Ionic's CSS
  variables like `[--height:auto]`, the safe area). Components have no stylesheets. How
  `src/styles.css` fits together:
  - Ionic's recommended stylesheets (core, normalize, structure, typography, the dark palette),
    plus its optional padding and text-alignment classes, are the reset; Tailwind's Preflight is left out, because it would also wipe Ionic components' own
    padding and margins.
  - Cascade layers, later wins: Tailwind's theme → Ionic's CSS → the app's base rules → Tailwind's
    utilities. So a utility beats Ionic's global CSS (e.g. `text-sm` on an `h2`).
  - Ionic's scoped components (`ion-textarea`, `ion-input`, `ion-list`) add their own styles at
    runtime, outside any layer, so they win over a utility on that element. Use Ionic's own
    property for it, or, when there's none, Tailwind's important modifier (`flex!`) with a
    comment saying why.
  - The app's shared names are Tailwind utilities too: `page` (a screen's content: centered, no
    wider than a phone; the room inside comes from Ionic's components), `muted` (secondary text)
    and `error`.
  - Dark mode: the `ion-palette-dark` class on `<html>` drives Ionic, the theme tokens and
    Tailwind's `dark:` variant. Colors switch by themselves, so templates rarely need `dark:`.
- **Button sizes follow what matters most:** a form's final action is the shared `SaveBar` (large,
  full width, solid). Each baby's Start / Pause is large, in the baby's color. Shortcuts
  (Start Both) are normal size and outlined; Discard is a text button.
- **Theme:** Rosé Pine (Dawn in light mode, the main variant in dark). All colors live in `src/theme/variables.css` (app tokens → Ionic's variables → the
  custom Ionic color `child`). Dark mode follows each parent's Appearance setting (System by default). A control inside a baby's card takes
  `color="child"` (Ionic's own `color` property); the card sets `--c` / `--c-rgb` from
  `getChildColors`, and utilities read it as `bg-child` / `border-child` / `bg-child-soft`. A control
  that shows text takes the font size of where it's placed (e.g. `DateTimePicker`'s time), so the
  caller sizes it with a utility on the container. Platform-specific (iPhone / Android)
  tweaks, if ever needed, go in `variables.css` under `.ios` / `.md`, with a comment saying why.
- **Times and amounts are picked, not typed:** `DateTimePicker` (Ionic's date | hour | minute wheels,
  with `min` / `max`) for every time, and `AmountPicker` (the amount shown big; a tap opens
  `ScrollPicker`, Ionic's wheel, from 0 to the schema's `max()`; optional − / + buttons with
  `plusMinusStep`) for minutes and ounces. Values are local date-times like "2026-10-07T13:40" (`toDateTimeValue`).
  On a baby's card under a shared row, `ChildDateTimePicker` and `ChildAmountPicker` show the
  shared value muted until the baby's own is picked.
- **Non-native inputs are custom controls** in `shared/controls/`: they implement `FormValueControl`
  (`value = model()`) or `FormCheckboxControl` (`checked = model()`) and bind with `[formField]` too.
  Validation never lives in a control; it belongs in the form's schema.
- **Per-item components:** each child card (`bottle-child-card`, `breast-timer-child-card`, `diaper-child-card`) and each timeline entry (`timeline-entry`) is its own component inside its
  feature folder. Form cards receive their slice of the form as a `FieldTree` input; cards that trigger
  immediate saves take plain inputs. The stopwatch cards call `BreastfeedService` themselves when tapped;
  the timeline entry emits outputs, because the timeline decides which one entry shows Delete.
- **Cards go inside `<app-child-card-grid [count]>`** (the add sheet's cards and the home screen's
  baby cards). A card component's host is `contents`, so its card is the grid item.
- **State:** one service per feature in `core/` (`HouseholdService`, `TimelineService`, `BreastfeedService`, `SleepService`), app-wide. Each
  holds its feature's data in signals (the copy of the database), plus its loading, saves and
  Supabase calls. A screen's form model holds what that screen shows and edits, refilled from the
  service where it shows database data (the Breast tab's `linkedSignal`). Global state
  outlives the screen, so it's cleared on sign-out. Components use the default (OnPush-style)
  change detection of Angular 22.

---

## 7. How secure is this?

**Overall: reasonably solid for a small household app.** The architecture is the standard
Supabase pattern, and the important parts are done correctly: no secret keys in the client, RLS on
every table, household-scoped policies, and membership that clients can't write to.
Things that would matter in a multi-tenant or high-value app matter less here. The gaps below
are ranked by how much they matter for *this* app.

### Good
- **Secrets:** only the publishable/anon key ships, which is how it's meant to be used. The
  `service_role` key is nowhere in the repo.
- **Passwords:** handled entirely by Supabase Auth (bcrypt, built-in rate limiting on auth
  endpoints). The app never stores them.
- **Transport:** HTTPS to both Render and Supabase.
- **RLS everywhere:** all 11 tables (`households`, `household_members`, `children`,
  `timeline_entries`, `bottle_feeds`, `breastfeeds`, `diaper_changes`, `sleeps`, `account_settings`,
  `household_invites`, `invite_code_attempts`) have RLS enabled. `anon` has no access, and
  `authenticated` gets only `SELECT`/`INSERT`/`UPDATE`/`DELETE`. Every household policy is scoped to
  `my_household_ids()`; `account_settings` is scoped to `auth.uid()`. Clients can't write
  `household_members` or touch the invite tables directly.
- **Sign-ups are open, but a new account sees nothing:** sign-up needs a 6-digit code emailed to
  the address (sent through Gmail SMTP). A new account has no membership row until it creates a
  household or accepts an invite. Invite codes are random, single-use, expire after 7 days, and
  `accept_invite` allows 10 tries an hour.
- **XSS surface is small:** Angular escapes all template output. There's no `innerHTML` or
  `bypassSecurityTrust*` anywhere in `src/`.
- **`security definer` functions** pin `search_path = ''`, are fully schema-qualified (the
  recommended hardening), act only on `auth.uid()`, and can't be called by `anon`.
- **Public repo:** nothing secret is in it. The keys in the dev and e2e files are Supabase's
  standard local defaults.

### Weaknesses / risks
1. **Long-lived sessions in `localStorage`.** Refresh tokens never expire by default and sit in
   readable storage. Anyone holding an unlocked phone has full access, forever. Any XSS (e.g. from a
   compromised npm dependency) could steal the token. *Mitigations:* the phone's own lock screen;
   sign out (global) from another device if a phone is lost; or delete/ban the user in the
   Supabase dashboard, which kills all their sessions.
2. **Little account management in the app:** password reset, Change Password and Delete Account
   exist, but no "sign out other devices". Recovering from a leaked password needs a password
   change or reset, or the dashboard.
3. **No MFA** and no password policy beyond 8+ characters.
4. **Backups:** the Supabase free tier gives you no backups you can download or restore yourself,
   and pauses the project after about 7 days of inactivity. **Data loss is the most realistic
   "security" risk** for this app.
5. **Any member can destroy everything:** the `households` policy is `for all`, so a member can
   `DELETE` the household row, which cascades to all children and timeline entries. The same goes for
   deleting children. That's fine between two trusted parents, but the API allows it (a bug or a
   malicious script could do it too). No soft-delete or audit trail.
6. **Multi-row writes are one transaction each:** saving an entry with its bottle or breastfeed
   row, and ending a breastfeed, are database functions (see "Timeline entries" above). Done &
   save for two babies is one call per baby, so if the second fails the first is already saved;
   tapping Done again saves the rest.
7. **Minor policy gap:** `created_by` has a default but isn't forced, so a member could insert or
   update it as the other parent. (A baby always belongs to the entry's household: the
   `(child_id, household_id)` foreign key enforces it.)
8. **No security headers:** `render.yaml` sets no `Content-Security-Policy`, `X-Frame-Options` /
   `frame-ancestors`, `Referrer-Policy`, or `Permissions-Policy`. A CSP limited to `self` +
   `*.supabase.co` (https + wss) would sharply limit what an XSS could do.
9. **Supabase dashboard account = master key.** Whoever controls the Supabase (and GitHub/Render)
    login controls everything. Make sure those accounts have strong passwords and 2FA.
10. **Forced reload on update** (`VERSION_READY` → `location.reload()`) can throw away a half-typed
    note in the sheet. That's a usability problem, not a security one.
