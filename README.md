# Dagen
![CI](https://github.com/rkdotxyz/dagen/actions/workflows/ci.yml/badge.svg)

*Dagen* is Swedish for "the day". It's a phone-first planner (an installable web app) that works across four horizons, the day, the week, the month and the quarter, and tracks where your time actually goes.

**Status:** v3.0, "Dagen Horizon", is complete (Phases 0–17), laid out like the Horizon prototype: a rail with the calendar screens (Day, Week, Month) and the rest (All tasks, Insights, settings), a Now bar, and one pop-up for adding anything. The plan it was built from is in [`docs/horizon-spec.md`](docs/horizon-spec.md). The look is a plain shadcn/ui base for now; the design comes later.

| Week | Day (phone) |
|---|---|
| ![The Week screen: seven days with fixed events, free hours, priorities and To place](docs/screenshots/week-desktop.png) | ![The Day screen on a phone: the week strip, free hours and the capacity bar](docs/screenshots/day-phone.png) |

| Month | Insights |
|---|---|
| ![The Month screen: a calendar with deadlines and monthly budgets](docs/screenshots/month-desktop.png) | ![The Insights screen: tiles, the split by life area and planned vs actual](docs/screenshots/insights-desktop.png) |

## What it does

**Hard things first, soft things fill what's left.** Fixed tasks (and events from the Google calendars you show in Dagen) take a day's capacity first. Flexible tasks use what remains, and Dagen tells you when a day is overpacked.

- **Day:** a headline that states the finding ("Friday · 3h free" or "Friday is overpacked by 0.5h"), the week strip, a fixed / planned / free bar, the day as a schedule with big times on the left, events from your Google calendars among them, and "Pull in a task".
- **Week:** the main planning screen. It has seven days, this week's priorities, and **To place**, for tasks without a day. Deadlines turn into "start by" pills. On a computer you can drag tasks between days.
- **Month:** a calendar of deadlines and one-off events, plus each Area's monthly hour budget, checked against the time the month really has. Below it, the quarter the month is in: triage your Areas into Active, Maintain and Paused, and each active Area's goal for the quarter.
- **All tasks:** every task in one table, with a day or without. Filter by open, no day, done, Area or words in the title, tick tasks off, and click one to edit it or give it a day.
- **Insights:** what got done against your budgets, for the week, month or quarter, counted from the tasks you tick off (at their estimate). It shows what's most behind, what's untouched, and where the hours went, split by Area.
- **Areas, in two levels:** each thing you're involved in (KTH, a project, the job search) is an Area, with sub-areas under it (KTH › DM2601). Each picks one of Google Calendar's 11 colours, the Google calendar its tasks go to, and a title prefix used in Google Calendar only ("KTH · Read chapter 3"). Sub-areas use their parent's unless they set their own. Top-level Areas have a status and a monthly budget.
- **The Areas canvas:** in Areas and settings, your Areas, sub-areas and calendars are boxes. Drag a line from an Area to a calendar to send its tasks there, or to another Area to put it underneath; delete a line to undo it. On a phone it's a list.
- **One form for everything:** + Add (or `N`) opens it. A task can be flexible, **fixed** (it can't move), or **repeating** (every day or every week, with an Until date). Events from your Google calendars open in the same form, and changes go back to Google. Time away is added in Areas and settings.
- **Rollover, with your say-so:** each morning Dagen asks whether yesterday's unfinished tasks should go back to To place, and counts how often each one was pushed. At 3 pushes it offers *Halve it* or *Drop*.
- **Away time:** days on a trip have no capacity.
- **Everywhere:**
  - Undo after every delete.
  - Copy or import the whole planner as JSON.
  - It's installable as a PWA, and works at 360px wide.
- **Sync:** one Google sign-in, at the bottom of the rail, saves to the cloud (Supabase) and connects Google Calendar (two-way sync for timed tasks). One Sign out ends both.

## Run it locally

    npm install
    npm run dev

Then open http://localhost:5173.

To try it with realistic sample data (RK's Areas, a week of classes, a trip and about 40 days of tracked time), open **http://localhost:5173/?seed=horizon**. This only works in development, and it replaces what's saved on that device.

`npm run check` runs lint, the tests and the build, the same as CI.

## Built with

React 19, Vite, Tailwind CSS with shadcn/ui, Supabase, the Google Calendar API, and Vitest with Testing Library. The rules live in plain, tested functions in `src/lib/`; the components draw them.

## Roadmap

- [x] Phase 0: Setup, GitHub and Vercel
- [x] Phase 1: Task list
- [x] Phase 2: Automated checks (GitHub Actions)
- [x] Phase 3: Categories and colours
- [x] Phase 4: The + create flow
- [x] Phase 5: Week strip and task actions
- [x] Phase 6: Recurring chores (v1.0)
- [x] Phase 7: Cloud and login
- [x] Phase 8: Push to Google Calendar
- [x] Phase 9: Two-way sync and busy calendars (v2.0)
- [x] Phase 10: Blueprint look with drawably
- [x] Plain shadcn/ui look in place of drawably, for now (the design comes later)

### Dagen Horizon (v3.0)

- [x] Phase 11: Data model, Areas, unplaced tasks (v2.1)
- [x] Phase 12: Week view, To place, rollover, deadlines (v2.2)
- [x] Phase 13: Timer and time log (v2.3)
- [x] Phase 14: Month view and budgets (v2.4)
- [x] Phase 15: Quarter view and away blocks (v2.5)
- [x] Phase 16: Insights (v2.6)
- [x] Phase 17: Polish and release (v3.0)
- [x] The Horizon layout: rail, Now bar, one pop-up, schedule-style Day, single-line Quarter timeline, life areas

### Later

- A designed look, built on the shadcn/ui base
- Time entries in a separate "Dagen log" Google calendar
- A timed grid for the Week view (drop a task at a time)
- AI suggestions for the week

See [`docs/build-log.md`](docs/build-log.md) for how it went.
