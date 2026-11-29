# Dagen build log

## Phase 0: Setup (v0.1)

**Date:** 2026-09-22

**What I did**
- Installed VS Code and Node.js LTS
- Created the project with Vite 8 (React template) inside an existing `dagen` folder using `npm create vite@latest . -- --template react`
- Replaced the starter page with "Dagen" and today's date; colour tokens with dark mode
- Git: first commit, published to GitHub from VS Code
- Connected the repo to Vercel: every push to main publishes the site

**Results**
- Dev server runs at localhost:5173
- Site opens on my phone from the vercel.app link

**What broke and how I fixed it**
- Nothing broke. Chose Oxlint as the linter (default).

**Learned**
- Git can run in a second terminal while the dev server keeps running
- VS Code's Publish Branch creates the GitHub repo, so there's no need to make it by hand

**Checklist**
- [x] Page shows Dagen and today's date locally and on phone
- [x] Code on GitHub
- [x] Committed and tagged v0.1


## Phase 2: Automated checks (v0.3)

**Date:** 2026-09-22

**What I did**
- Added Vitest, jsdom and Testing Library; 3 unit tests for storage and 6 behaviour tests for the task list
- New scripts: test, test:watch, and check (lint + test + build, the same as CI)
- Lint now fails on warnings (--deny-warnings)
- GitHub Actions workflow running lint, test and build on every pull request and on main
- Broke ticking on purpose to watch the check go red, then fixed it
- Ruleset on main: pull request required, checks must pass

**What broke and how I fixed it**
- npm test failed with "Invalid hook call" and all 6 App tests red. Cause: @testing-library/react was missing from the project, so Node found a copy outside the project that brought a second React with it. Fixed by installing the dev dependencies again.

**Learned**
- Two copies of React in one run breaks all hooks; `npm ls <package>` shows what's actually installed
- Tests only guard what they check: matching text ignores extra spaces, so a "trims spaces" test needed tightening to be real
- CI runs on a clean machine, which catches files you forgot to commit

**Checklist**
- [x] 9 tests pass locally and in CI
- [x] Saw the check go red, then green
- [x] Tagged v0.3


## Phase 3: Categories and colours (v0.4)

**Date:** 2026-10-01

**What I did**
- Added src/config.js: eight categories, each with a name, a hex colour and Google Calendar's colour id
- Home screen is now stacked collapsible sections, one per category, with a colour dot and a count of what's left
- Each section has its own +, so adding a task never means picking a category
- storage.js migrates tasks with no category, or an unknown one, to the default category
- Collapsed sections are remembered under their own storage key
- Rewrote App.test.jsx for the new behaviour; added config tests (unique ids, valid hex, Google colour ids 1-11)

**Results**
- 18 tests passing locally and in CI
- Phase 1 tasks reappeared under Personal instead of disappearing

**What broke and how I fixed it**
- CI failed on the pull request: the old App.test.jsx was still in place, so six tests looked for 'Task name', the single add box that no longer exists. Fixed by pasting in the rewritten test file and pushing again.

**Learned**
- Grouping is a view, not a second copy: one list of tasks, each section gets tasks.filter(...)
- Data you edit by hand deserves tests too; a typo in a colour now fails a check
- When behaviour changes on purpose, its tests change with it. A red test can mean "update me", not only "fix the app"
- within(...) in tests searches inside one section, which is how you prove a task landed in the right place

**Checklist**
- [x] Eight coloured sections, each with its own +
- [x] Folding remembered after a reload
- [x] Old tasks rescued into Personal
- [x] Merged via PR, tagged v0.4


## Phase 5: Week strip and task actions (v0.6)

**Date:** 2026-10-05

**What I did**
- Monday-first week strip with arrows, a Today button, swipe, and dots for days with tasks or clashes
- Sections now show one day at a time; new tasks default to the day being viewed
- TaskForm does double duty: add, or edit an existing task with +15m / +1h / Tomorrow chips
- shiftStart moves a task across midnight correctly

**What broke and how I fixed it**
- (fill in)

**Learned**
- (getDay() + 6) % 7 is the whole Monday-first convention
- useRef holds a value between redraws without causing one, which is right for a swipe position
- Accessible names carry meaning: the day buttons are named "Tomorrow, 2 tasks, has a clash", and the tests read the same name a screen reader would
- Touch events travel upwards, so the swipe handlers belong on the whole strip

**Checklist**
- [x] Week strip, day filtering, editing
- [x] 69 tests passing
- [x] Merged via PR, tagged v0.6


## Phase 11: Data model, Areas, unplaced tasks (v2.1)

**Date:** 2026-11-27

**What I did**
- Saved the Horizon spec as `docs/horizon-spec.md`, with my answers to its open questions (keep the 8 categories, rollover as a morning prompt, every busy calendar counts as fixed time)
- Tasks gained `day`, `areaId`, `fixed`, `due`, `priority`, `rolled` and `doneAt`. A task can now be timed, "any time" on a day, or unplaced (no day yet)
- New `placement.js` (`placementOf`, `dayOf`, `timeOf`, `withDay`). Every place that called `splitStart(task.start)` on a task now goes through it, because `start` can be null
- New `migrate.js`, shared by `storage.js` and `cloud.js`: old local saves and old cloud rows load with every field kept and the new ones defaulted. Cloud tasks are migrated too now (they weren't before)
- Areas, time entries, the running timer, away blocks and settings are saved locally and in the cloud row. Only Areas and settings have screens so far
- An Areas panel (header button): add, edit, delete, restore, last worked on, the active-Area limit warning, and the settings (free hours, active limit, rollover)
- Deleting an Area that tasks still use asks first, then archives it. Its name stays on old tasks, greyed out
- The task form has an Area picker (grouped by category; picking one sets the category), "Any time" in the time list, and a "No day yet" chip
- A simple "To place" list under the categories for tasks with no day
- Google Calendar: only timed tasks are sent. Unplacing a task deletes its event. Incoming changes for unplaced tasks are ignored, and an old event's "cancelled" can't delete a task that was placed again
- Ticking a task notes when (`doneAt`)
- README roadmap fixed (it still said Phase 4) and Phases 11–17 added

**What broke and how I fixed it**
- (fill in)
- Five storage and cloud tests failed because a saved task now loads back with extra fields. That was on purpose, so the tests changed from "exactly equal" to "everything kept"
- The Area form's "Hours per month must be 0 or more." never showed: the browser's own `min="0"` check blocked the submit first. Fixed with `noValidate`, so the inline message always shows

**Learned**
- (fill in)

**Checklist**
- [x] Old local and cloud data load unchanged (tests for both)
- [x] Tasks can be saved without a day, and survive a reload
- [x] Google never gets an event for an unplaced task
- [x] `npm run check` passes: 205 tests
- [ ] Merged via PR, tagged v2.1


## Between 11 and 12: shadcn/ui instead of drawably

**Date:** 2026-11-27

**What I did**
- Removed drawably (the hand-drawn controls and the blueprint theme)
- Added Tailwind CSS and shadcn/ui. Its components live in `src/components/ui/` as our own code: Button, Card, Input, NativeSelect, Badge, Checkbox, Switch, Label
- Neutral shadcn theme in `index.css`, light and dark following the system setting. Category colours stay as dots
- Real icons (lucide) for the arrows, +, edit and delete buttons, with the same accessible names
- `@/` path alias, `components.json` so `npx shadcn add <component>` works, and a test setup file for jsdom's missing ResizeObserver

**What broke and how I fixed it**
- (fill in)
- Every test with a checkbox or switch failed with "ResizeObserver is not defined": Radix measures its controls and jsdom can't. Fixed with a do-nothing stand-in in `src/test-setup.js`

**Learned**
- (fill in)

**Checklist**
- [x] No test needed changing: they find things by label and role, not by look
- [x] Works at 360px, light and dark
- [ ] Merged via PR


## Phase 12: Week view, To place, rollover, deadlines (v2.2)

**Date:** 2026-11-27

**What I did**
- `capacity.js`: free hours = base − fixed − planned. Fixed time is merged so overlaps count once. Away days have zero. Week and month totals list the overpacked days
- `deadlines.js`: a start-by day from the deadline and estimate (2h a day + 1 day buffer, in `config.js`), and the states overdue / start now / upcoming
- `rollover.js` as a **morning prompt** (my choice): "2 tasks didn't happen. Move them to To place?" Only on a yes do they move, with "pushed N×". Fixed, done and recurring tasks never roll over. "Not now" waits until tomorrow
- `planning.js`: the week's priorities (5 at most), the To place order, Halve it, and the headline sentences
- Tabs (Day, Week; Month, Quarter, Insights shown as coming soon) at the bottom on a phone and the top from 900px, kept in the address (`#week`) and remembered
- The Week screen: "Week 48 has 6h of slack" or "Thursday is overpacked", dates · fixed · planned · clashes, seven days (stacked on a phone, columns on a computer), fixed things with a lock and a solid band, a "now" line, away days covered, tap to edit
- Priorities this week, and To place with deadline pills, "Place on…", and Halve it / Drop (with Undo) once a task is pushed 3 times
- Drag on a computer: from To place onto a day (any time, or its old time), between days, and back to To place
- The Day screen states its finding ("Friday · 3h free" / "overpacked by 0.5h") with a fixed / planned / free bar
- The task form: Task or Fixed event, a deadline, Priority, and messages instead of silently doing nothing. Repeats can make fixed events with an Area
- Busy calendars are fetched a week at a time, cached in memory, and count as fixed time

**What broke and how I fixed it**
- (fill in)
- Fixed items in the Week view floated out of their cards: the class name `fixed` is also Tailwind's `position: fixed`. Renamed to `is-fixed`
- The fifth tab didn't fit on a phone: a shadcn Button's padding is a Tailwind class, which beats a stylesheet rule. Set the sizes as Tailwind classes on the tab instead

**Learned**
- (fill in)

**Checklist**
- [x] Plan a week and see which days are overpacked, busy calendars included
- [x] Unfinished work comes back as "pushed 1×" after saying yes in the morning
- [x] `npm run check` passes: 265 tests
- [ ] Merged via PR, tagged v2.2


## Phase 13: Timer and time log (v2.3)

**Date:** 2026-11-27

**What I did**
- `timer.js`: one timer. `startTimer` stops whatever ran first and saves it, and `stopTimer` saves exactly one entry. Under a minute is thrown away, and the app says so. Also `logAsPlanned`, `isLogged`, the clock format, and the check for hand-logged entries
- The Now bar, sticky on every screen: the running label with its colour dot, a clock counting every second (HH:MM:SS), and Stop. With nothing running: Resume last and Log time
- ▶ Start on every task, on the Day screen, the Week screen and To place. The running one says "running"
- Log as planned on a block that's over with nothing logged. Once logged, it isn't offered again
- Log time by hand (what, Area, day, from, to; an end before the start means past midnight), and editing an entry with the same form
- The Time log on the Day screen: the day's entries with their total, plus edit, and delete with Undo
- The toast is now general: an Undo after Drop or deleting an entry, or just a message
- The timer and entries were already saved locally and in the cloud since Phase 11, so a running timer survives closing the app

**What broke and how I fixed it**
- (fill in)
- Lint caught `setNow()` called straight inside an effect. It wasn't needed: the clock already reads 00:00:00 for the second before its first tick

**Learned**
- (fill in)

**Checklist**
- [x] A running timer survives a reload
- [x] Every stop makes exactly one entry; under a minute makes none
- [x] Log as planned is only offered once
- [x] `npm run check` passes: 290 tests
- [ ] Merged via PR, tagged v2.3


## Phase 14: Month view and budgets (v2.4)

**Date:** 2026-11-27

**What I did**
- `month.js`: the calendar grid (whole Monday-first weeks), each day's labels (deadlines, one-off fixed events, priorities, two at most plus "+N more"), the headline and sub-line, and the budget check
- The Month tab: "December has 112h free" or "3 overpacked days in December", with planned hours · deadlines · tracked hours. Tapping a day opens it on the Day screen
- Away days are hatched, overpacked days get an amber edge, and a caption explains why weekly things aren't in the cells
- Monthly budgets: one row per Area that isn't paused, − / + an hour at a time, and a bar of all budgets against the month's hours after fixed time, saying "Over by 12h…" or "8h unbudgeted…"
- Busy calendars fetched for every week the month touches (same cache as the Week screen). Repeating Google events are marked, so a weekly seminar stays out of the cell labels
- `previewChores`: weekly chores and lectures count in the month's hours WITHOUT being saved, so viewing a month never sends 30 days of copies to Google Calendar

**What broke and how I fixed it**
- (fill in)
- The headline said 112h free but the budgets said 108h: lectures on away days were subtracted from a month total that already gave those days zero. The budget room is now added up day by day, never below zero
- A "Final crit" label spilled over its date: its class was `fixed` again, which is Tailwind's `position: fixed`. Renamed to `cell-fixed`

**Learned**
- (fill in)

**Checklist**
- [x] Month free hours, budget totals and the over/under message are tested
- [x] Deadline labels land on the right day
- [x] `npm run check` passes: 312 tests
- [ ] Merged via PR, tagged v2.4


## Phase 15: Quarter view and away blocks (v2.5)

**Date:** 2026-11-28

**What I did**
- `quarter.js`: a rolling three months from a chosen month, status cycling (active → maintain → paused), which Areas get a lane, each lane's bar and markers, away bands, and tracked hours against three months of budget
- `placeLabels`: a pure function that puts each marker's label right, flips it left, shortens it, or hides it, so labels never cover a marker or each other. Tested with a "nothing overlaps" check over a crowded lane
- The Quarter tab: "6 active Areas this quarter, more than 5", ‹ › by three months
- Triage: Active · Maintain · Paused. Tapping an Area moves it to the next column (saved)
- Timeline: month names and week ticks, one lane per Area with dates or dated things, a bar from start to end, round markers for deadlines, square ones for one-off fixed events, away blocks hatched across all lanes, a red line for today. Scrolls sideways inside its own box on a phone
- Outcomes: each active Area's goal (or a prompt to write one, edited in place) and "tracked / budget × 3" hours
- Areas can have start and end days. Away blocks can be added, edited and deleted (with Undo) in the Areas panel; days inside them have no free hours on every screen
- Removed the old note in the Areas panel that said free hours start working "next phase"

**What broke and how I fixed it**
- (fill in)
- A test run crossed midnight and a timer test failed: a timer started 30 minutes earlier now belonged to yesterday, which is right. The test now opens the day the entry started on (going back a week if that's a Monday's yesterday)
- Triage chips were centred and cut to "Räck…" on a phone: the Button's own classes win over the stylesheet, and three columns are too narrow at 360px. A Tailwind class aligns them, and the columns stack on phones

**Learned**
- (fill in)

**Checklist**
- [x] Status cycling, which lanes are drawn, and label placement are tested
- [x] Away days have no capacity in Day, Week, Month and Quarter
- [x] `npm run check` passes: 336 tests
- [ ] Merged via PR, tagged v2.5


## Phase 16: Insights (v2.6)

**Date:** 2026-11-28

**What I did**
- `insights.js`: tracked time (entries plus the running timer up to now) and planned time (tasks on days up to today) by category and by Area. Also budget against actual scaled to the period, most behind, untouched longest, paused but still used, estimates against reality, Areas touched per day, the top labels, the balance score, and the headline
- Every metric returns null or an empty list with no data, so the screen shows "—" and a hint, never NaN
- The Insights tab, the last one to arrive: a Week / Month / Quarter switch, a headline that states the finding, four stat tiles, one bar split by category with a legend of hours and percentages, planned against actual per Area (an outline for the budget, a fill for tracked, amber under 50%), 14 small bars of Areas per day (amber at 6 or more), and where the hours went
- Ran the chart colour checker on the category colours. Two fail (Meals' yellow is too light, Classes is grey) and several are low-contrast, but they're Google Calendar's and can't change. So every slice is named in words with its numbers, slices have a 2px gap and a thin outline, and hovering shows the exact figures

**What broke and how I fixed it**
- (fill in)
- Two of my hand-worked test answers were wrong (who had been untouched longest; which category came first). The code was right; the expectations were fixed

**Learned**
- (fill in)

**Checklist**
- [x] Every metric tested with fixed fixtures, including no data
- [x] No NaN anywhere, even empty
- [x] `npm run check` passes: 358 tests
- [ ] Merged via PR, tagged v2.6


## Phase 17: Polish and release (v3.0)

**Date:** 2026-11-28

**What I did**
- Undo after every delete: tasks (a deleted chore's "skip this day" is undone too), chore rules, Areas (deleted or archived), time entries, away time and dropped tasks. One `putBack` helper puts things back where they were
- Data: Copy as JSON (falls back to a text box when the browser blocks the clipboard) and Import JSON, which checks the text first and replaces everything with an Undo. Import goes through the same safe defaults as a cloud row
- One global "+ Add" form, and the N key on a computer (ignored while typing in a field)
- A welcome card for a brand-new planner: "Start by adding your Areas"
- The 360px pass: on touch screens every button and field is at least 44px (Tailwind's `pointer-coarse:`), and checkboxes and switches get an invisible 44px hit area. The Week view's Start button moved under the title, and the header buttons wrap together
- Reduced motion: transitions and animations are switched off when the system asks (in since the shadcn/ui swap)
- A dev-only sample planner at `?seed=horizon` (`src/lib/devSeed.js`), left out of the production build, and used for the README screenshots
- The install description is now "Plan the day, the week and the quarter.", and the version is 3.0.0
- README: features, screenshots and the roadmap, all ticked

**What broke and how I fixed it**
- (fill in)
- The screenshots showed Week titles breaking mid-word ("DM 260 1 stu dio") at 1280px, once the Start button and the tick took their share of a narrow column. Start moved to its own line, and words now only break when one can't fit at all
- On a phone, "Repeats" wrapped onto a line by itself. The three header buttons are now one group that wraps together

**Learned**
- (fill in)

**v3.0 acceptance checklist (from the spec)**
- [x] Old local and cloud data load with nothing lost
- [x] A task can exist with no day, appear in To place, and never reach Google Calendar
- [x] Unfinished flexible tasks roll over (after the morning question) with a visible "pushed N×"; fixed, done and recurring ones never do
- [x] Every deadline task shows start now / start by / overdue correctly
- [x] Week and Month flag overpacked days, counting busy Google events
- [x] One timer at a time; it survives reloads and syncs through the cloud
- [x] Insights numbers match hand-calculated fixtures
- [x] Every view works at 360px, with no page-level sideways scroll
- [x] `npm run check` passes and CI is green
- [ ] README and build log updated (done here), and `v3.0` tagged after this is merged


## After v3.0: the Horizon layout

**Date:** 2026-11-29

**What I did**
- Restructured every screen after the "Horizon planner" prototype, keeping Dagen's colours and font. Decisions are in `docs/horizon-spec.md` (and asked one by one, rather than guessed)
- A rail of screens on the left (a tab row on top on a phone): Quarter · Month · Week · Day · Insights · Areas and settings, each with a note of where it is (W48, Nov), the legend, and where the planner is saved. Opens on the Week
- The Now bar on every screen: pulse, what's running, a big clock, Stop / Resume / Log time, and + Add
- One pop-up (`Editor.jsx`) for adding and editing, with Task · Event · Log time · Area tabs and Delete inside (Undo as before)
- One Event form for a one-off fixed event, a weekly one (with Until; delete this one or the series) and time away. Weekly rules got a first day and an Until (`recurring.js`). New plain chores aren't offered; old ones keep working and can be stopped in Areas and settings
- Week: a fullness bar, seven columns of blocks (scrolling sideways on a phone), Priorities and To place on the side
- Day: the week strip and capacity bar stay; the category sections became a time-ordered schedule with Start / Log as planned, + Event, + Task, "Pull in a task", and the Time log beside it
- Month: only the month's own days, labels, and the budgets card beside
- Quarter: calendar quarters (Oct–Dec), triage cards, ONE timeline line of dates and deadlines with labels stacked above and below (`stackLabels`), outcomes
- Insights: calendar quarters, tiles with the number first, time split by life area
- Areas get a life area (Study, Career, Making, Life), guessed from their category. Colours reuse category colours; blocks and dots take their Area's life-area colour
- Areas and settings as a screen: the Areas table, planning settings, account and Google Calendar, your data (with Start empty)
- Rewrote the App tests for the new structure (92); README screenshots retaken

**What broke and how I fixed it**
- (fill in)
- Tests failed on a Sunday: "tomorrow" is in next week's strip. The test helper now moves a week either way
- The timeline's top row of labels ran into the month names; the rows moved down under them

**Learned**
- (fill in)


## After v3.0: All tasks, a simpler rail, one sign-in

**Date:** 2026-11-29

**What I did**
- An All tasks screen in the rail, between Day and Insights: every task in one table, with a day or without (fixed events and repeating copies stay on the calendar screens)
- Show: Open · No day · Done · All, with counts; filters by Area (or no Area) and words in the title
- Tick to mark done; click a title to edit it in the pop-up, where you can give it a day. A day or deadline that has passed shows in the warning colour
- Rules in `src/lib/allTasks.js`, with tests. No new storage: tasks without a day were already saved (and synced to Supabase when signed in)
- Folded the Quarter screen into the Month: triage and outcomes now sit under the month calendar (`QuarterAreas.jsx`), for the quarter the month is in. The timeline and its label rules are gone; an old `#quarter` link opens the Month
- The rail is two groups, Day · Week · Month and All tasks · Insights · Areas and settings, and Dagen opens on the Day
- One Google sign-in at the bottom of the rail (`AccountBox.jsx`) saves to your account and connects Google Calendar; one Sign out ends both. On a phone it's in Areas and settings, next to the busy calendars

**What broke and how I fixed it**
- Tasks never reached Google Calendar and the rail said "Sending…" forever. The Horizon layout PR had dropped the `getCategory` import in App.jsx, so every send crashed before its first request (no test covers a real token). Restored the import, made "Sending…" always clear (try/finally), and turned on oxlint's `no-undef` so a missing import fails the check

**Learned**
- (fill in)


## After v3.0: Areas and sub-areas, one form, no time tracking

**Date:** 2026-11-29

**What I did**
- **One form:** Task and Event are one thing. A task has a Fixed switch (needs a day and a time) and Repeats (every day or week, from its day, with Until). One day's copy of a flexible series can be edited on its own; a fixed series (a lecture) opens as the series. Time away moved to Areas and settings, with its own small form. Every series is listed in settings to edit or stop
- **Time tracking removed:** the timer, the Now bar clock, the time log and Log time are gone. Insights, the Month line and the quarter's outcomes count ticked-off tasks at their estimate (`src/lib/done.js`). Old entries are no longer read or saved
- **Areas in two levels:** Areas → sub-areas replace the 8 categories and the 4 life areas. Each Area picks a Google colour (the 11), a Google calendar and a title prefix (Google only); sub-areas inherit what they don't set. Status, budget and the quarter goal are top-level only. Old Areas become top-level ones in their category's colour (`migrateArea`)
- **Google Calendar per Area:** each task goes to its Area's calendar, with its colour and prefix (`lookFor` in calendarSync.js). Moving a task to an Area with another calendar deletes the old event and makes a new one. The prefix is stripped from titles coming back
- **Calendar events editable:** events from the calendars you enable show in their Area's colour (the Area that sends to that calendar), open in the same form, and save back to Google (PATCH, or move to another calendar); Delete removes them in Google
- **The Areas canvas:** React Flow (@xyflow/react 12): Areas, sub-areas and calendars as boxes; drag a line to link (Area → calendar, Area → Area), delete a line to unlink, drag boxes to place them (saved in settings). Rules in `src/lib/areaGraph.js`. Loaded only when shown; a list on phones and on request
- The rail's legend lists your top-level Areas

**What broke and how I fixed it**
- The canvas couldn't fit a dozen Areas: React Flow stops zooming out at 50%. Allowed 20%, and centred the calendar column
- Delete didn't remove a selected line: React Flow only listens for Backspace by default. Both keys now
- The time-away save handler had the same name as the storage function, so the save effect would have called it. Renamed it

**Learned**
- (fill in)
