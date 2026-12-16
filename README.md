# Maezel

A calm baby tracker for feeds, diapers and sleep, built for twins. Both parents log from their own phone
and see the same timeline, live. It installs from the browser as an app (a PWA), so there's no app
store.

Try it at **[maezel.onrender.com](https://maezel.onrender.com)**.

## What it does

- **Bottle, breastfeed, diaper, sleep and note:** log every baby at once from one sheet. Each baby is saved
  as their own entry.
- **Breastfeed stopwatches:** one per baby, with pause, resume and fixing the time afterwards. A feed
  keeps running when the app is closed, and either phone can pick it up.
- **Sleep:** mark a baby (or both) asleep now and awake later, or log a sleep after the fact. The
  timeline shows when each baby fell asleep and woke up, with a lane per baby while they slept.
- **Home screen:** a card per baby with the time since their last feed, wet and dirty diaper and
  whether they're asleep or awake, then a timeline grouped by day, with "Since you last checked"
  on top.
- **Households:** create one, add up to four babies, and invite the other parent with an invite
  link (one link per person).
- **Accounts:** sign up with an emailed code, reset a password, delete your account.

[FEATURES.md](FEATURES.md) lists every feature with the test that proves it, and
[USE-CASES.md](USE-CASES.md) explains why each behavior works the way it does.

## Tech

Angular 22 (standalone components, signals, Signal Forms), Ionic 9, Tailwind CSS 4, and Supabase
(Postgres with row-level security, Auth, Realtime). The app talks to Supabase directly; there's no
server of its own. [TECHNICAL.md](TECHNICAL.md) explains how it all fits together.

## Run it locally

Needs Node 24 (see `.nvmrc`) and Docker.

```sh
npm install
npx supabase start   # local Postgres, Auth, Realtime and an email inbox (Mailpit)
npx ng serve         # http://localhost:4200
```

Sign in as `parent-a@example.com` or `parent-b@example.com`, password `password123` (from
`supabase/seed.sql`). Emails sent by the local stack land in Mailpit; `npx supabase status` prints
its URL. `npx supabase db reset` rebuilds the local database from `supabase/migrations/`.

**Tests:** `npm run e2e` runs the end-to-end tests (Playwright, iPhone and Android profiles). Each
run makes its own throwaway Supabase stack, so it never touches your dev data. `npm run e2e:ui`
lets you watch them.

## Host your own

1. **Supabase:** create a project at <https://supabase.com>, then
   `npx supabase link --project-ref <ref>` and `npx supabase db push` to apply the migrations.
2. **Auth emails:** in the dashboard, paste `supabase/templates/confirmation.html` and
   `recovery.html` into the "Confirm signup" and "Reset password" templates (the app uses 6-digit
   codes, not links), and set up custom SMTP so the codes reach real inboxes.
3. **Point the app at it:** put the project URL and its publishable (anon) key in
   `src/environments/environment.ts`. That key is public by design; never put the secret
   (`service_role`) key in the app.
4. **Deploy:** `render.yaml` is a [Render](https://render.com) Blueprint for a free static site. Any
   static host works: build with `npm run build`, publish `dist/maezel/browser`, and send every path
   to `index.html`.
5. **Install:** open the site on a phone, then Share → Add to Home Screen (iPhone Safari) or the
   menu → Install app (Android Chrome).

## License

[AGPL-3.0](LICENSE). Copyright (C) 2026 Jake Weber.

Contributions: this repo isn't accepting pull requests right now. Issues and ideas are welcome.
