# Maezel: supported features

Every feature the app supports today, and the tests that prove it works. A feature is only listed
here once it has a passing test. When you add or change a feature, update this file in the same
change.

The real situations behind these features, and the behaviors decided for them, are in
`USE-CASES.md`.

The tests are end-to-end (`e2e/*.spec.ts`, Playwright): a real browser drives the app against the
local Supabase stack that each run creates for itself, on an iPhone (WebKit) and an Android
(Chromium) profile. Run `npm run e2e` (Docker must be running), or `npm run e2e:ui` to watch.

## Signing in

| Feature | Tests |
|---|---|
| Sign in with email and password | `e2e/sign-in.spec.ts`: a parent signs in and lands on the home screen |
| A failed sign-in shows why and can be retried right away | `e2e/sign-in.spec.ts`: a failed sign-in can be retried without editing the form |
| Sign Out (in the Profile); the app is locked until you sign in again | `e2e/sign-in.spec.ts`: signing out returns to the login page, and the app stays locked |
| The Profile opens from the header's Profile button, shows who's signed in, and closes with × | `e2e/sign-in.spec.ts`: the profile opens from the header, shows who is signed in, and closes |
| Every password field has an eye button to show or hide what's typed | No end-to-end test yet |
| Change Password (Profile → Change Password): the current password, then the new one twice; a wrong current password shows under its field | `e2e/change-password.spec.ts`: a wrong current password is shown under that field; new passwords that don't match can't be saved; a changed password signs in, and the old one no longer does |
| Delete Account (in the Profile, after a confirm): the login goes; as the last member the household goes too; otherwise the household and what you logged stay for the others | `e2e/account-deletion.spec.ts`: deleting your account as the last member deletes the household too; deleting your account leaves the household, and what you logged, for the others; Cancel keeps the account |
| The Privacy Policy and Terms of Use open without signing in, linked from sign-up | `e2e/legal-pages.spec.ts`: the Privacy Policy and Terms of Use open without signing in; sign-up opens both over the form, and Close returns to it as it was |

## Bottle feeds

| Feature | Tests |
|---|---|
| Log a bottle for every baby at once, each with their own amount and milk type | `e2e/bottle-feed.spec.ts`: logs a bottle for both babies, with their own amount and milk |
| Each baby's bottle is their own entry; bottles saved together share one timeline line, a row per baby | `e2e/bottle-feed.spec.ts`: both babies' bottles saved together share one line, a row per baby; `e2e/household-babies.spec.ts`: four babies' bottles each get their own row |
| Leave a baby out of a feed | `e2e/bottle-feed.spec.ts`: a baby can be left out of a feed |
| Save needs at least one baby | `e2e/bottle-feed.spec.ts`: Save stays disabled until at least one baby is included |
| − / + change the amount by 0.5 oz (the wheel picks whole ounces; no quick-pick chips) | `e2e/bottle-feed.spec.ts`: − and + change the amount by half an ounce |
| Each baby's amount pre-fills from their last bottle | `e2e/bottle-feed.spec.ts`: each baby's amount pre-fills from their last bottle |

## Breastfeeds

| Feature | Tests |
|---|---|
| One stopwatch per baby: start, pause, resume | `e2e/breastfeed-timer.spec.ts`: a stopwatch starts, pauses and resumes |
| Start Both / Pause Both | `e2e/breastfeed-timer.spec.ts`: Start both and Pause both control every stopwatch |
| Fix the time without moving the start: the difference comes out of (or goes into) the paused time, a pause still going included | `e2e/breastfeed-paused-time.spec.ts`: the baby fed while paused: adding those minutes keeps the start |
| The minutes wheel stops at the time since the start | `e2e/breastfeed-paused-time.spec.ts`: the minutes wheel stops at the time since the start |
| Fix the start keeping the paused time: an earlier start adds time, a later one takes it off; the minutes wheel then goes up to the time since the new start; saved with the time shown | `e2e/breastfeed-paused-time.spec.ts`: moving the start keeps the paused time: the minutes follow the start |
| Before Start, a start picked on "Started Set time ▾" (up to 7 days back) isn't saved, and fills in how long with the time since then (up to 120) while it still reads 0:00; Start carries on from there | `e2e/breastfeed-timer.spec.ts`: a start set before Start fills in how long, and Start counts on from there |
| A start picked after how long leaves how long alone | `e2e/breastfeed-timer.spec.ts`: a second start before Start keeps how long |
| Start after a start and how long set before it carries on from how long | `e2e/breastfeed-timer.spec.ts`: Start carries on from how long, after a start and how long set before it |
| Log a breastfeed after the fact: a start and how long, in either order | `e2e/breastfeed-timer.spec.ts`: a feed can be logged after the fact: the start, then how long; a feed can be logged after the fact: how long, then the start |
| Before Start, how long alone is saved as just finished | `e2e/breastfeed-timer.spec.ts`: with no start set, how long alone is saved as just finished |
| Done & Save logs each baby's minutes | `e2e/breastfeed-timer.spec.ts`: Done & save logs the minutes for each baby who fed |
| Each baby's breastfeed is their own entry, at their own start | `e2e/breastfeed-timer.spec.ts`: each baby's breastfeed is its own entry; a paused and resumed breastfeed is saved at the time it first started; `e2e/household-babies.spec.ts`: four babies' breastfeeds each get their own row |
| With a baby still feeding and another added after the fact, Done & Save asks: save the added baby and keep the timer going, finish everyone, or cancel | `e2e/breastfeed-timer.spec.ts`: with a baby still feeding, a baby added after the fact can be saved on their own; Cancel on the still feeding question saves nothing; one baby's running timer doesn't touch the other baby's feed |
| A paused baby isn't still feeding: Done & Save saves everyone without asking | `e2e/breastfeed-timer.spec.ts`: a paused baby isn't still feeding, so Done & save saves everyone without asking |
| One baby's running timer doesn't touch the other baby's feed (removing it, saving both) | `e2e/breastfeed-timer.spec.ts`: one baby's running timer doesn't touch the other baby's feed |
| Take one baby out of a running breastfeed (the × on their card) | No end-to-end test yet |
| Clear one baby's start or how long picked before Start (the × on their card shows as soon as either is picked) | `e2e/breastfeed-timer.spec.ts`: a baby's × shows once a start or how long is picked, and clears just that baby |
| Discard a running breastfeed | `e2e/breastfeed-timer.spec.ts`: Discard throws the running breastfeed away |
| A running breastfeed shows a banner that reopens the stopwatches | `e2e/breastfeed-timer.spec.ts`: a running breastfeed shows a banner that reopens the stopwatches |
| Stopwatches keep running when the app is closed | `e2e/breastfeed-timer.spec.ts`: a running breastfeed survives closing and reopening the app |
| Minutes and bottle ounces are picked on a wheel: tap the number | No end-to-end test yet |
| A breastfeed is at most 120 minutes per baby: the wheels only go to 120, and a longer timer can't be saved until it's fixed | No end-to-end test yet |
| After a pause and resume, Started still shows when the feed first started | `e2e/breastfeed-timer.spec.ts`: after a pause and resume, Started still shows when the feed first started |
| A paused and resumed breastfeed is saved at its first start time | `e2e/breastfeed-timer.spec.ts`: a paused and resumed breastfeed is saved at the time it first started |
| Past feed (the Breast tab's second tab): a feed that already happened, with Started and How long both required, shared rows for several babies, and Save Selected | `e2e/edit-entries.spec.ts`: Past feed: the shared Started and How long go for every baby switched on |
| A past feed can't end in the future or overlap any of the baby's feeds, going or finished, so one can be added while a feed is going once its times are clear of it | `e2e/edit-entries.spec.ts`: Past feed adds a feed while one is going, once its times are clear of it; Past feed catches an overlap with an older feed, not just the newest |

## Notes

| Feature | Tests |
|---|---|
| Log a timestamped note with no feed | `e2e/note.spec.ts`: logs a note with no feed |
| A note can be for some of the babies (a checkbox per baby), or with none checked for the household; the timeline names its babies | `e2e/note.spec.ts`: a note can be for some of the babies; a note for both babies names both, with none checked it names no baby |
| A blank note can't be saved | `e2e/note.spec.ts`: Save note stays disabled until something is written |
| Notes go on the Note tab; the Bottle, Breast, Diaper and Sleep tabs have no note boxes | `e2e/note.spec.ts`: notes go on the Note tab: the other tabs have no note boxes |

## Diapers

| Feature | Tests |
|---|---|
| Log a diaper for every baby at once: Wet, Dirty or Both; each baby starts left out, and picking one turns them on | `e2e/diaper.spec.ts`: logs a diaper for both babies, each with what was in it; a baby can be left out of a change |
| Save needs at least one baby | `e2e/diaper.spec.ts`: Save stays disabled until at least one baby is included |
| Deleting a baby's last dirty diaper takes it off their card | `e2e/diaper.spec.ts`: deleting a baby's last dirty diaper takes it off their card |
| Each baby's diaper is their own entry | `e2e/household-babies.spec.ts`: four babies' diapers each get their own row |

## Sleep

| Feature | Tests |
|---|---|
| The Sleep tab's Active Timer: Start Sleep on an awake baby's card starts their sleep, End Sleep on an asleep baby's ends it, each as it's tapped | `e2e/sleep.spec.ts`: Start Sleep with Fell asleep left at Now starts a sleep, and End Sleep ends it |
| Start Sleep starts at a picked Fell asleep time, End Sleep ends at a picked Woke up time (picking alone saves nothing) | `e2e/sleep.spec.ts`: Start Sleep starts the sleep at a picked Fell asleep time; End Sleep ends a sleep at a picked Woke up time, and picking it alone ends nothing |
| End Sleep waits until the sleep is a minute old, so no sleep is 0 minutes; a picked Woke up must be after Fell asleep | `e2e/sleep.spec.ts`: End Sleep waits until the sleep is a minute old, so no sleep is 0 minutes; End Sleep ends a sleep at a picked Woke up time, and picking it alone ends nothing |
| A sleep can't start before the baby's last sleep ended ("Overlaps an existing sleep") | `e2e/sleep.spec.ts`: a baby can't start sleeping before their last sleep ended |
| A shared Fell asleep row for two or more awake, and a shared Woke up row for two or more asleep: Start Both / End Both with two babies, the babies' names with more | `e2e/sleep.spec.ts`: the shared Fell asleep time starts both babies then; Start Both, then End Both, at Now; `e2e/household-babies.spec.ts`: Start puts all four to sleep and End wakes them, and one baby's End Sleep ends only theirs; with two asleep and two awake, the shared Fell asleep starts only the awake pair; with three babies, End ends the two asleep at the shared Woke up and leaves the awake one |
| With one baby asleep and one awake, each card does its own baby | `e2e/sleep.spec.ts`: with one baby asleep and one awake, each card does its own baby |
| A sleep started by mistake is removed with its × | `e2e/sleep.spec.ts`: a sleep started by mistake is removed with its ×, after a confirm |
| Past sleep (the Sleep tab's second tab): a sleep that already happened, with both times required, shared rows for several babies, and Save Selected | `e2e/sleep.spec.ts`: Past sleep saves a sleep that already happened, with both times; a past sleep that wakes up before it fell asleep is not saved; the shared Fell asleep and Woke up times on Past sleep log a past sleep for both |
| A past sleep can't overlap any of the baby's sleeps, going or finished, so one can be added while the baby is asleep once its times are clear of it; an edit doesn't overlap itself | `e2e/edit-entries.spec.ts`: Past sleep adds a sleep while the baby is asleep, once its times are clear of it; Past sleep catches an overlap with an older sleep, not just the newest; editing a sleep onto an older sleep is caught, but its own times are not an overlap |
| At most one sleep going per baby, even with both phones tapping at once | No end-to-end test yet |
| A sleep shows in the timeline as "Fell asleep" and "Woke up · slept 1h 40m" | `e2e/sleep.spec.ts`: Start Sleep with Fell asleep left at Now starts a sleep, and End Sleep ends it |
| In the minute a baby wakes up, anything else logged shows above (after) the Woke up line; in the minute they fall asleep, below (before) the Fell asleep line | `e2e/sleep.spec.ts`: a bottle logged at the minute a baby woke up shows above their Woke up line |
| A Sleeping banner shows while a baby sleeps ("Baby B 1h 31m"), and tapping it opens the Sleep tab | `e2e/sleep.spec.ts`: a Sleeping banner shows while a baby sleeps, and opens the Sleep tab |
| A wake-up counts as new in "Since you last checked" | No end-to-end test yet |
| Sleep lanes: a thin column per baby beside the rail, filled while they were asleep | No end-to-end test yet |
| A gap line says "· both asleep" when every baby was asleep across it | `e2e/sleep.spec.ts`: a gap both babies slept through says so |
| Deleting either sleep line deletes the sleep | `e2e/sleep.spec.ts`: deleting either line of a sleep removes both |
| A sleep started on one phone shows on the other | `e2e/sleep.spec.ts`: a sleep saved on one phone shows on the other |
| A baby card line: "Asleep 40m ●" in the baby's color, "Awake 1h 5m", or "Sleep none" (Profile → Baby cards → Sleep) | `e2e/sleep.spec.ts`: turning off Sleep takes it off the cards, and it stays off |

## Editing

| Feature | Tests |
|---|---|
| Tap a timeline line to edit it: every baby on the line, with what was saved | `e2e/edit-entries.spec.ts`: tapping a bottle on the timeline edits it; tapping a diaper on the timeline edits it |
| Edit a note's text and who it's for | `e2e/edit-entries.spec.ts`: tapping a note on the timeline edits its text and who it is for |
| A finished sleep edits on the Past sleep form | `e2e/edit-entries.spec.ts`: tapping a finished sleep on the timeline edits its times, on the Past sleep form |
| A sleep still going opens the Sleep tab's Active Timer | `e2e/edit-entries.spec.ts`: tapping a sleep still going opens the Sleep timer, where End Sleep ends it |
| A finished breastfeed edits on the Past feed form | `e2e/edit-entries.spec.ts`: tapping a finished breastfeed edits it, on the Past feed form |
| An edited entry shows (muted, above the form) who added it and who last edited it, with when | `e2e/edit-entries.spec.ts`: an edited entry shows who added it, and who last edited it once it has been edited |
| Delete Entry (red, under the form) asks first, then deletes the line | `e2e/edit-entries.spec.ts`: Delete Entry asks first, and Cancel keeps the entry; Delete Entry deletes every baby on the line once confirmed |

## Timeline and home screen

| Feature | Tests |
|---|---|
| Entries are grouped by day, with "Today" for today | `e2e/timeline.spec.ts`: today's entries are listed under a Today heading |
| The timeline doesn't show who logged an entry (it's saved, for editing a saved entry later) | `e2e/bottle-feed.spec.ts`: logs a bottle for both babies, with their own amount and milk |
| A card per baby: "Since last" Feed / Wet / Dirty, each as the time since (e.g. "4h 8m") or "none" | `e2e/bottle-feed.spec.ts`: the baby cards say how long since the last feed, under "Since last"; `e2e/diaper.spec.ts`: logs a diaper for both babies, each with what was in it |
| Pick which lines the cards show (Profile → Baby cards); each parent picks their own | `e2e/baby-card-settings.spec.ts`: turning off Last dirty diaper takes it off the cards, and it stays off; each parent picks their own lines |
| "Last 24 h" on each card: number of feeds (bottles and breastfeeds together), bottle ounces, breastfeed minutes, wet and dirty diapers, total sleep. Feeds and total sleep are on by default; each line is its own switch (Profile → Baby cards: last 24 h), per parent | `e2e/baby-card-totals.spec.ts`: by default the cards show the number of feeds and total sleep; bottles and breastfeeds count as feeds, while ounces and breastfeed minutes stay apart; a diaper with both counts as wet and dirty, and one from 30 hours ago does not count; total sleep counts only the part inside the 24 hours, and a sleep still going up to now; turning off Number of feeds stays off, only for this parent; with every Last 24 h line off, no heading |
| Scrolling to the bottom loads older entries (30 at a time) | `e2e/timeline.spec.ts`: scrolling to the bottom loads the older entries |
| The last-fed card finds a feed older than the loaded entries | `e2e/timeline.spec.ts`: the last-fed card shows a feed older than the timeline's first page |
| Swipe an entry left to delete it, after a confirm, or cancel | `e2e/timeline.spec.ts`: swiping an entry left offers Delete, which removes it once confirmed; Cancel on "Delete this entry?" keeps the entry |
| Swiping a line saved for several babies deletes every baby's entry on it, after one confirm naming them | `e2e/bottle-feed.spec.ts`: swiping a combined line deletes both babies' bottles, after one confirm naming both |

## Analytics

| Feature | Tests |
|---|---|
| The chart button on Home opens Analytics: each total (feeds, sleep, wet and dirty diapers, bottle ounces, breastfeed minutes) as a line chart with a line per baby in their color, and day by day, over the last 7 days | `e2e/analytics.spec.ts`: the chart button opens Analytics, with each total day by day for each baby |
| A chip per baby, in their color, turns their line and numbers on or off; every baby is on to start | `e2e/analytics.spec.ts`: every baby shows side by side, and turning a baby's chip off hides their numbers |
| Calendar days: a sleep across midnight counts on each day | `e2e/analytics.spec.ts`: a sleep across midnight counts on each day |
| From and To pick the days shown | `e2e/analytics.spec.ts`: To picks the last day shown |
| Export: a CSV with a row per baby per day and every total (shared through the phone's share sheet where it can, else downloaded) | `e2e/analytics.spec.ts`: Export gives a CSV with a row per baby per day, every total in it |

## Household (in the Profile)

| Feature | Tests |
|---|---|
| Rename the babies; past entries follow the new name | `e2e/baby-names.spec.ts`: renaming a baby also renames them in past entries |
| A blank name isn't saved: the field says "Enter a name" | `e2e/baby-names.spec.ts`: a blank name isn't saved |
| Pick each baby's color (Blue, Pink, Gold, Peach, Lavender); both parents see it | `e2e/baby-colors.spec.ts`: picking a baby's color saves it for both parents |
| Add a Baby, up to four | `e2e/household-babies.spec.ts`: four babies sit two by two, and a bottle logs all four; four babies is the most: there's no Add a baby |
| Remove a baby (after a confirm): their card and their entries go | `e2e/household-babies.spec.ts`: removing a baby takes away their card and their entries |
| Three babies sit side by side (Home and the Add sheet), four two by two; "Start all" for three or more | `e2e/household-babies.spec.ts`: three babies sit side by side; four babies sit two by two, and a bottle logs all four; Start all and Pause all control all four, and one baby's × takes only theirs |
| The members list, invite links (create, copy, delete), and Leave Household | No end-to-end test yet |
| Create a household or join one with an invite code (the Welcome page after sign-up) | No end-to-end test yet |
| Invite links: open one signed out to create an account or sign in, then join; reopening it once in the household says you're already in it; offline, Try again | No end-to-end test yet |

## Appearance (in the Profile)

| Feature | Tests |
|---|---|
| System (follow the phone), Light or Dark; switches right away and is saved to your account | `e2e/appearance.spec.ts`: choosing Dark switches the app to dark mode and follows you to another phone |
| Each parent has their own appearance | `e2e/appearance.spec.ts`: each parent has their own appearance |

## Two phones in sync

| Feature | Tests |
|---|---|
| A feed logged on one phone appears on the other without reloading | `e2e/live-sync.spec.ts`: the other parent's phone shows a new feed without reloading |
| A breastfeed started on one phone shows on the other | `e2e/live-sync.spec.ts`: the other parent's phone sees a breastfeed start |
| Opening the stopwatches without pressing Start creates nothing | `e2e/two-phones-breastfeed.spec.ts`: opening the stopwatches without starting one doesn't create anything |
| One parent starts a breastfeed, the other joins in and saves it; start times carry over | `e2e/two-phones-breastfeed.spec.ts`: one parent starts a feed, the other joins in and saves it |
| Either parent can pause and resume the stopwatches | `e2e/two-phones-breastfeed.spec.ts`: the other parent pauses and resumes the stopwatches |
| Either parent can fix when a baby started | `e2e/two-phones-breastfeed.spec.ts`: the other parent fixes when a baby started |
| Either parent can discard the breastfeed | `e2e/two-phones-breastfeed.spec.ts`: the other parent discards the feed |
| The breastfeed is logged by the parent who pressed Done & Save | `e2e/two-phones-breastfeed.spec.ts`: one parent starts a feed, the other joins in and saves it; the other parent pauses and resumes the stopwatches |
| The other phone's open stopwatches close when the feed is saved or discarded | `e2e/two-phones-breastfeed.spec.ts`: one parent starts a feed, the other joins in and saves it; the other parent discards the feed |
