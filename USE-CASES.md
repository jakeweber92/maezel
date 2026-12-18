# Maezel: use cases

The real situations the app is built for, in plain words: what's going on, what you tap, and what
you get. When a behavior is up for debate, settle it here first, then build it. `FEATURES.md`
lists every feature with the test that proves it; this file says _why_ each behavior exists.

Two people use the app (both parents), each on their own phone.

## Breastfeeds

### The rules everything below follows

- **Before Start is tapped, nothing is saved.** A start time and a duration picked before Start are
  a draft on this phone. Swiping the sheet closed throws the draft away.
- **A start picked while the time reads 0:00 fills in the time since then** (a start 10 minutes ago
  reads 10:00). Once a duration is there, picking a start doesn't change it, and picking a duration
  never moves the start.
- **Start never jumps the time.** It carries on from what the timer shows. A start picked before
  stays where it is, and any gap between it and the time shown counts as paused.
- **Done & Save saves a draft with a duration as a finished feed**, without tapping Start.
- **Once a timer has started, the start and the time are linked.** Moving the start changes the
  time. Changing the time leaves the start put, and the difference counts as paused.
- **120 minutes is the most a baby's feed can be.** No wheel offers more, a started timer's start
  can't move earlier than 120 minutes before where it would read 0:00, and Done & Save refuses a
  timer that's over (for example, one left running all night).
- **A feed can't end in the future.** Before Start, the duration wheel stops at the time since the
  picked start, and the start can't be later than now minus the picked duration.

### Live feeds

| # | What's going on | What you do | What you get | Test |
|---|---|---|---|---|
| 1 | She's latching now | Start | The timer counts from now | `breastfeed-timer.spec.ts`: a stopwatch starts, pauses and resumes |
| 2 | Burping break | Pause, then Resume | The paused time isn't counted | `breastfeed-timer.spec.ts`: a stopwatch starts, pauses and resumes |
| 3 | Forgot to press Start: she began 10 minutes ago | Start, then Started ▾ → 10 minutes ago | The time jumps to 10:xx and keeps counting | `breastfeed-paused-time.spec.ts`: moving the start keeps the paused time |
| 4 | She latched 5 minutes ago, before anyone tapped anything | Started ▾ → 5 minutes ago, then Start | The time reads 5:00 as soon as the start is picked, and Start counts on from there | `breastfeed-timer.spec.ts`: a start set before Start fills in how long, and Start counts on from there |
| 4b | Picked a start and a duration, then she goes back on | Started ▾ and the time, then Start | The timer counts on from the duration; the rest is paused | `breastfeed-timer.spec.ts`: Start carries on from how long, after a start and how long set before it |
| 5 | Forgot to pause: the timer reads 25, but she fed 20 | Tap the time → 20 | It reads 20:00; the start doesn't move (the 5 minutes count as paused) | `breastfeed-paused-time.spec.ts`: the baby fed while paused: adding those minutes keeps the start (its "fewer minutes" step) |
| 6 | Forgot to Resume: paused, but she kept feeding | Tap the time → the real minutes | The missed minutes are added back, up to the time since the start | `breastfeed-paused-time.spec.ts`: the baby fed while paused: adding those minutes keeps the start |
| 7 | Forgot to stop: she finished at 20, the timer reads 45 | Tap the time → 20, then Done & Save | Saved as 20 minutes | No end-to-end test of the whole case yet (fixing the time: case 5's test) |
| 8 | Timer left running all night | Done & Save refuses (over 120); tap the time → the real minutes | Saved once it's fixed | No end-to-end test yet |
| 9 | Both babies at once | Start Both / Pause Both (Start all / Pause all with 3 or 4) | Every timer starts or pauses together | `breastfeed-timer.spec.ts`: Start both and Pause both control every stopwatch; `household-babies.spec.ts`: Start all and Pause all control all four |
| 10 | Tapped Start on the wrong baby | The × on that baby | Just that baby's timer is thrown away | `breastfeed-timer.spec.ts`: removing the only running baby's timer keeps the sheet open |
| 10b | Picked a start or how long on the wrong baby | The × on that baby (it shows as soon as either is picked) | Just that baby's picks are cleared, nothing to confirm | `breastfeed-timer.spec.ts`: a baby's × shows once a start or how long is picked, and clears just that baby |
| 11 | Changed our minds about the whole feed | Discard | Everything running is thrown away | `breastfeed-timer.spec.ts`: Discard throws the running breastfeed away |
| 12 | The other parent is holding the phone | Either phone | Both phones show the same timers, live, and either can fix or save them | `two-phones-breastfeed.spec.ts` |
| 13 | The app was closed mid-feed | Reopen it | The timer kept counting; the banner reopens it | `breastfeed-timer.spec.ts`: a running breastfeed survives closing and reopening the app |

### After the fact (logging a feed that's already over)

| # | What's going on | What you do | What you get | Test |
|---|---|---|---|---|
| 14 | "20 minutes, 8 hours ago" | Tap the time → 20, then Started ▾ → 8 hours ago, then Done & Save | Saved as 20 minutes, at the picked start | `breastfeed-timer.spec.ts`: a feed can be logged after the fact: how long, then the start |
| 15 | Same, in the other order | Started ▾ → 8 hours ago, then the time → 15, then Done & Save | Saved as 15 minutes, at the picked start | `breastfeed-timer.spec.ts`: a feed can be logged after the fact: the start, then how long |
| 16 | "She just fed for 20 minutes" | Tap the time → 20, then Done & Save | Saved as 20 minutes, ending now | `breastfeed-timer.spec.ts`: with no start set, how long alone is saved as just finished |
| 16b | A duration picked, then the start | Tap the time → 20, then Started ▾ → a time | The 20 minutes stay; the start doesn't overwrite them | `breastfeed-timer.spec.ts`: a second start before Start keeps how long |

### One baby still feeding, another added after the fact

Done & Save normally ends every feed. When a baby is still feeding (counting, not paused) and
another baby was added after the fact (never started, a duration picked), it asks first: "Baby A
still feeding: save Baby B now and keep the timer going, or finish everyone?"

| # | What's going on | What you do | What you get | Test |
|---|---|---|---|---|
| 16c | Baby A is feeding; Baby B fed earlier | Baby B's time → 15, Done & Save, "Save Baby B" | Baby B is saved; Baby A keeps going and the sheet stays open | `breastfeed-timer.spec.ts`: with a baby still feeding, a baby added after the fact can be saved on their own |
| 16d | Same, but both are done | Done & Save, "Finish both" (or "Finish all") | Both are saved | `breastfeed-timer.spec.ts`: one baby's running timer doesn't touch the other baby's feed |
| 16e | Changed your mind | Done & Save, Cancel | Nothing is saved | `breastfeed-timer.spec.ts`: Cancel on the still feeding question saves nothing |
| 16f | Baby A is paused, not feeding | Done & Save | No question: everyone is saved | `breastfeed-timer.spec.ts`: a paused baby isn't still feeding, so Done & save saves everyone without asking |

### Decided against

- **Blocking Start after a duration or an old start.** Not needed: Start never jumps, so it can't
  make a feed too long.
- **A note box per baby** on the Bottle, Breast and Diaper tabs. They took too much room; notes go
  on the Note tab.
- **A Save button on each baby.** One button and the "still feeding" question cover it.
- **Asking before swiping away an unsaved after-the-fact feed.** It's a few taps to redo.

### Known gaps

- A fixed feed (case 7) is saved as ending when Done & Save was tapped, not when she stopped.
  Nothing shows the end time today.

### Each baby is their own entry

Every baby is on one screen (up to four), but each baby's feed is saved as their own entry in the
timeline: their own time, their own Delete. Done & Save / Save still saves everyone in one tap.

| # | What's going on | What you do | What you get | Test |
|---|---|---|---|---|
| 17 | Both babies fed together | Start Both, move each Started back, then Done & Save | Two entries, each with its own minutes | `breastfeed-timer.spec.ts`: each baby's breastfeed is its own entry |
| 17b | Four babies, some fed | Start A and C, pause C, add D after the fact, Done & Save, "Finish all" | A, C and D are saved with their own minutes; B has nothing | `household-babies.spec.ts`: four babies' breastfeeds each land on their own line |
| 18 | Tandem feed, but Baby B latched later | Start Both, move each Started back, then Done & Save | Each entry is at that baby's own start | `breastfeed-timer.spec.ts`: a paused and resumed breastfeed is saved at the time it first started |
| 19 | Baby A is feeding now; Baby B's feed from earlier still needs logging | Baby A: Start. Baby B: Started ▾ and the time, then Done & Save | Two separate entries, each at its own time; removing Baby A's timer leaves Baby B's untouched | `breastfeed-timer.spec.ts`: one baby's running timer doesn't touch the other baby's feed |
| 20 | Delete one baby's feed but not the other's | Open the line's entry, remove that baby (editing a saved entry, not built yet) | Only that baby's entry goes. For now, swiping a line saved for both deletes both, after one confirm naming both | Not yet (needs editing). `bottle-feed.spec.ts`: swiping a combined line deletes both babies' bottles |
| 21 | Both parents on their phones | Either phone starts, fixes or saves any baby | Each baby's entry is shared live, and saved by whoever taps Done & Save | `two-phones-breastfeed.spec.ts` (who saved it isn't shown until editing a saved entry, so not checked end to end; both phones tapping Start for the same baby at the same moment: no end-to-end test) |

## Bottles

| # | What's going on | What you do | What you get | Test |
|---|---|---|---|---|
| 1 | Both babies had a bottle | Each baby's amount and milk, then Save | Logged for both, each with their own amount and milk, as their own entry | `bottle-feed.spec.ts`: logs a bottle for both babies, with their own amount and milk |
| 2 | Only one baby had a bottle | Turn the other baby off, then Save | Only that baby is logged | `bottle-feed.spec.ts`: a baby can be left out of a feed |
| 3 | Same amount as last time | Nothing: it's filled in | Each baby's amount starts at their last bottle | `bottle-feed.spec.ts`: each baby's amount pre-fills from their last bottle |
| 4 | Each baby is their own entry | Save | One line per baby, each with only their own amount | `bottle-feed.spec.ts`: each baby's bottle is its own entry |
| 5 | Four babies, different bottles | Each baby's amount and milk, Save; later only B and D | Every line matches its baby; A and C keep only their first bottle | `household-babies.spec.ts`: four babies' bottles each land on their own line |

## Sleep

Each baby's sleep is their own entry: it starts when they fell asleep and ends when they woke up.
At most one sleep is going per baby.

| # | What's going on | What you do | What you get | Test |
|---|---|---|---|---|
| 1 | Who's asleep right now? | Look at the baby cards | "Asleep 40m ●" in the baby's color, or "Awake 1h 5m" | No end-to-end test yet |
| 2 | Baby A just went down | Sleep tab, Start Sleep on Baby A | Baby A's card counts the time asleep; the timeline shows "Baby A: Fell asleep" | No end-to-end test yet |
| 3 | Both went down at once | Start Both | Each baby has their own sleep going | No end-to-end test yet |
| 4 | Baby B woke up, Baby A is still asleep | End Sleep on Baby B | Only Baby B's sleep ends: "Baby B: Woke up · slept 1h 40m" | No end-to-end test yet |
| 5 | Both are up | End Both | Every baby's sleep ends | No end-to-end test yet |
| 6 | Forgot to log a nap: 1:00 to 2:30 | Pick Fell asleep 1:00 (it starts), pick Woke up 2:30, then End Sleep | One finished sleep at those times | `e2e/sleep.spec.ts`: a past sleep is logged with both times, and picking Woke up alone ends nothing |
| 7 | Both phones tap Start Sleep for the same baby | Either phone | One sleep, not two | No end-to-end test yet |

## Notes

| # | What's going on | What you do | What you get | Test |
|---|---|---|---|---|
| 1 | Something worth remembering with no feed ("woke at 2am, soothed") | Note tab, type, Save | A timestamped note in the timeline | `note.spec.ts` |
