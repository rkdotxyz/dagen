/*
  App.jsx — the main component of Dagen.

  Since the Horizon layout: a rail of screens on the left (a row along
  the top on a phone), the Now bar at the top of every screen, and one
  pop-up (Editor.jsx) for adding and editing anything. App keeps all the
  data and the rules for changing it; the screens only draw and report.

  App owns the tasks, which sections are folded, and which day you're
  looking at. Everything else is worked out from those three on every
  redraw: the week in the strip, the markers on it, the clashes, and the
  tasks each section shows.

  Since Phase 11 it also owns your Areas and settings, and carries the
  time entries, running timer and away blocks that later phases fill in.
  A task can now have no day (it waits in To place) or a day with no
  time (any time). Anything that needs a task's day asks placement.js.

  Since Phase 12 there are two screens, Day and Week, chosen by the tab
  bar and remembered in the address (#week). Each keeps its own place:
  the Day screen its day, the Week screen its week. App also asks the
  morning rollover question, and fetches busy calendars a week at a time.

  Since Phase 14 there's a Month screen too, with the monthly hour
  budgets. Its sums include weekly chores and lectures as previews
  (recurring.js), so a month of copies is never saved or sent to Google.

  Since Phase 16 the Insights screen compares what you planned with what
  you tracked (insights.js), for this week, month or quarter.

  After v3.0 there's an All tasks screen: every task in one table, with
  a day or without, and filters (allTasks.js).

  Since Phase 15 there's a Quarter screen (triage, a timeline, outcomes),
  and away blocks can be added in the Areas panel.

  Since Phase 13 it runs the one timer (timer.js): starting a task stops
  whatever ran before, every stop saves one time entry, and both the
  timer and the entries are saved, here and in the cloud.
*/

import { useEffect, useRef, useState } from 'react'
import AllTasksView from './components/AllTasksView.jsx'
import DayView from './components/DayView.jsx'
import Editor from './components/Editor.jsx'
import InsightsView from './components/InsightsView.jsx'
import MonthView from './components/MonthView.jsx'
import NowBar from './components/NowBar.jsx'
import QuarterView from './components/QuarterView.jsx'
import Rail from './components/Rail.jsx'
import RolloverPrompt from './components/RolloverPrompt.jsx'
import SettingsView from './components/SettingsView.jsx'
import Toast from './components/Toast.jsx'
import WeekView from './components/WeekView.jsx'
import Welcome from './components/Welcome.jsx'
import { DEFAULT_CATEGORY_ID, DEFAULT_TAB, TABS } from './config.js'
import { showCounts } from './lib/allTasks.js'
import { activeCount, createArea, isInUse, removeArea, updateArea } from './lib/areas.js'
import { toBusyBlocks } from './lib/busy.js'
import { createBusyCache, uniqueEvents } from './lib/busyCache.js'
import { describePlanner, exportPlanner } from './lib/backup.js'
import { daySummary } from './lib/capacity.js'
import { monthWeekStarts, shiftMonth } from './lib/month.js'
import { halved, itemsOn, placeOn, toPlaceList } from './lib/planning.js'
import { dropFutureCopies, eventRecord } from './lib/events.js'
import { quarterRange } from './lib/quarter.js'
import { rollOver, rolloverCandidates } from './lib/rollover.js'
import { putBack } from './lib/undo.js'
import {
  canLogAsPlanned,
  elapsedSeconds,
  entriesOn,
  entryMinutes,
  lastEntry,
  logAsPlanned,
  startTimer,
  stopTimer,
  timerFor,
} from './lib/timer.js'
import { applyPlan, isEmptyPlan, planSync, signatureOf } from './lib/calendarSync.js'
import { fromPlanner, loadPlanner, savePlanner } from './lib/cloud.js'
import { conflictsById } from './lib/conflicts.js'
import {
  createEvent,
  deleteEvent,
  listCalendars,
  listChangedEvents,
  listRangeEvents,
  updateEvent,
} from './lib/googleCalendar.js'
import { applyIncoming } from './lib/incoming.js'
import { missingTasks, previewChores, skipKey } from './lib/recurring.js'
import { isConfigured, supabase } from './lib/supabase.js'
import {
  addDays,
  formatShortDay,
  isoWeek,
  monthDays,
  startOfWeek,
  toStart,
  todayISO,
  weekDays,
} from './lib/dates.js'
import { TASK_DEFAULTS } from './lib/migrate.js'
import { dayOf, timeOf, withDay } from './lib/placement.js'
import {
  loadAreas,
  loadAway,
  loadEntries,
  loadSettings,
  loadTimer,
  saveAreas,
  saveAway,
  saveEntries,
  saveSettings,
  saveTimer,
  loadRolloverAsked,
  loadTab,
  saveRolloverAsked,
  saveTab,
  loadBusyCalendars,
  loadCollapsed,
  loadSent,
  loadSyncedAt,
  loadSkipped,
  loadTasks,
  loadTemplates,
  saveBusyCalendars,
  saveCollapsed,
  saveSent,
  saveSyncedAt,
  saveSkipped,
  saveTasks,
  saveTemplates,
} from './lib/storage.js'

// What Dagen asks Google for. "calendar.events" is permission to make and
// change events; "calendar.readonly" is for Phase 9, when the conflict
// check starts reading your lectures. Asking for both now means one trip
// through Google's consent screen instead of two.
const CALENDAR_SCOPES = [
  'https://www.googleapis.com/auth/calendar.events',
  'https://www.googleapis.com/auth/calendar.readonly',
].join(' ')

function makeId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7)
}

// Adds any recurring chores that this day should have and doesn't yet.
// Returns the list unchanged when there's nothing to add, so React has
// no reason to redraw.
function fillChores(tasks, day, templates, skipped) {
  const extra = missingTasks(templates, day, tasks, skipped)
  if (extra.length === 0) return tasks

  return [...tasks, ...extra.map((task) => ({ id: makeId(), ...task }))]
}

// The same for several days at once: the Week screen needs all seven
// days' chores (and fixed lectures) to add up their hours.
function fillDays(tasks, days, templates, skipped) {
  return days.reduce((current, day) => fillChores(current, day, templates, skipped), tasks)
}

// Which screen to open on: the address says (#week), otherwise the last
// one you used, otherwise the Week screen. Only screens that exist yet are accepted.
function initialTab() {
  const ready = (id) => TABS.some((tab) => tab.id === id && tab.ready)
  const fromHash = window.location.hash.replace('#', '')
  if (ready(fromHash)) return fromHash
  const saved = loadTab()
  return ready(saved) ? saved : DEFAULT_TAB
}

// How long the Undo toast stays.
const TOAST_MS = 6000

// What the week strip shows under each day: how many tasks are still to
// do, and whether any of them clash. { "2026-10-05": { count, hasConflict } }
function dayMarkers(tasks, conflicts) {
  const markers = {}

  for (const task of tasks) {
    if (task.status === 'done') continue

    // A task with no day has nowhere on the strip to be counted.
    const day = dayOf(task)
    if (day === null) continue

    const marker = markers[day] ?? { count: 0, hasConflict: false }

    marker.count += 1
    if (conflicts[task.id]) marker.hasConflict = true

    markers[day] = marker
  }

  return markers
}

function App() {
  // Today's chores are filled in as the app starts, before anything is
  // drawn. Doing it here rather than in an effect means no extra redraw,
  // and no risk of a loop.
  const [tasks, setTasks] = useState(() =>
    fillChores(loadTasks(), todayISO(), loadTemplates(), loadSkipped()),
  )
  const [collapsed, setCollapsed] = useState(() => loadCollapsed())
  // The day the strip is on. Dagen always opens on today: this is state,
  // not something saved, so closing and reopening comes back to today.
  const [selectedDay, setSelectedDay] = useState(() => todayISO())
  // Today, checked again whenever you come back to the app, so a tab left
  // open overnight knows it's a new day (and asks the rollover question).
  const [today, setToday] = useState(() => todayISO())
  // Which screen, and where the Week screen is (any day in its week).
  const [tab, setTab] = useState(() => initialTab())
  const [weekDay, setWeekDay] = useState(() => todayISO())
  // And the Month screen's place: any day in the month it shows.
  const [monthDay, setMonthDay] = useState(() => todayISO())
  // And the Quarter screen's: its three months start from this day's month.
  const [quarterDay, setQuarterDay] = useState(() => todayISO())
  // Which period the Insights screen looks at: week, month or quarter.
  const [insightsPeriod, setInsightsPeriod] = useState('week')
  // The day the rollover question was last answered.
  const [rolloverAsked, setRolloverAsked] = useState(() => loadRolloverAsked())
  // The message at the bottom: { message, actionLabel?, onAction? } or null.
  const [toast, setToast] = useState(null)
  // What the pop-up shows, or null when it's closed (see Editor.jsx).
  const [form, setForm] = useState(null)
  // The recurring chore rules, and the "don't bring this one back" list.
  const [templates, setTemplates] = useState(() => loadTemplates())
  const [skipped, setSkipped] = useState(() => loadSkipped())
  // Who's signed in, or null. Supabase calls this a session.
  const [session, setSession] = useState(null)
  const [syncing, setSyncing] = useState(false)
  // What Google Calendar already knows about, and how it's going.
  const [sent, setSent] = useState(() => loadSent())
  const [sending, setSending] = useState(false)
  const [failures, setFailures] = useState(0)
  // What else is booked on the day you're looking at, and which
  // calendars that comes from.
  const [busy, setBusy] = useState([])
  const [calendars, setCalendars] = useState([])
  const [busyCalendars, setBusyCalendars] = useState(() => loadBusyCalendars())
  // Phase 11: the things you're involved in, and the planner's settings.
  // Entries, the timer and away blocks have no screens yet (Phases 13
  // and 15), but they're loaded and saved already, so nothing written by
  // a newer version on another device is ever thrown away here.
  const [areas, setAreas] = useState(() => loadAreas())
  const [settings, setSettings] = useState(() => loadSettings())
  const [entries, setEntries] = useState(() => loadEntries())
  const [activeTimer, setActiveTimer] = useState(() => loadTimer())
  const [away, setAway] = useState(() => loadAway())
  // Busy events, kept per calendar and week for as long as the app is
  // open. useRef keeps the same cache across redraws without causing any.
  const busyCache = useRef(null)
  // Bumped when you come back to the app, so busy calendars are re-read.
  const [busyRefresh, setBusyRefresh] = useState(0)

  useEffect(() => {
    saveTasks(tasks)
  }, [tasks])

  useEffect(() => {
    saveCollapsed(collapsed)
  }, [collapsed])

  useEffect(() => {
    saveTemplates(templates)
  }, [templates])

  useEffect(() => {
    saveSkipped(skipped)
  }, [skipped])

  useEffect(() => {
    saveSent(sent)
  }, [sent])

  useEffect(() => {
    saveBusyCalendars(busyCalendars)
  }, [busyCalendars])

  useEffect(() => {
    saveAreas(areas)
  }, [areas])

  useEffect(() => {
    saveSettings(settings)
  }, [settings])

  useEffect(() => {
    saveEntries(entries)
  }, [entries])

  useEffect(() => {
    saveTimer(activeTimer)
  }, [activeTimer])

  useEffect(() => {
    saveAway(away)
  }, [away])

  useEffect(() => {
    saveTab(tab)
  }, [tab])

  // Coming back to the app: is it a new day? Did a calendar change?
  useEffect(() => {
    function wakeUp() {
      setToday(todayISO())
      busyCache.current?.clear()
      setBusyRefresh((count) => count + 1)
    }

    window.addEventListener('focus', wakeUp)
    return () => window.removeEventListener('focus', wakeUp)
  }, [])

  // N opens the Add form on a computer, unless you're typing somewhere:
  // in a field, a list or a text box, N is just the letter N.
  useEffect(() => {
    function handleKey(event) {
      if (event.key !== 'n' && event.key !== 'N') return
      if (event.metaKey || event.ctrlKey || event.altKey) return
      const target = event.target
      const typing =
        target instanceof HTMLElement &&
        (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))
      if (typing) return

      event.preventDefault()
      // Not while the pop-up is already open.
      setForm((current) => current ?? { kind: 'task', day: '' })
    }

    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [])

  // The back button changes the address; follow it to that screen.
  useEffect(() => {
    function followHash() {
      const id = window.location.hash.replace('#', '')
      if (TABS.some((item) => item.id === id && item.ready)) setTab(id)
    }

    window.addEventListener('hashchange', followHash)
    return () => window.removeEventListener('hashchange', followHash)
  }, [])

  // The Week screen adds up all seven days, so their chores (and fixed
  // lectures made by rules) must exist. fillDays returns the same list
  // when nothing is missing, so this can't loop.
  useEffect(() => {
    if (tab !== 'week') return
    setTasks((current) => fillDays(current, weekDays(weekDay), templates, skipped))
  }, [tab, weekDay, templates, skipped])

  // The toast disappears by itself after a few seconds.
  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(() => setToast(null), TOAST_MS)
    return () => clearTimeout(timer)
  }, [toast])

  // A mirror of the two lists that incoming changes need. Reading them
  // through a ref means the sync below doesn't have to restart every time
  // a task changes, and never works from a stale copy either.
  const latest = useRef({ tasks: tasks, sent: sent })

  useEffect(() => {
    latest.current = { tasks: tasks, sent: sent }
  }, [tasks, sent])

  // Ask Supabase who's signed in, then listen for changes: signing in,
  // signing out, or a session restored when you reopen the app.
  useEffect(() => {
    if (!supabase) return

    supabase.auth.getSession().then(({ data }) => setSession(data.session))

    const { data } = supabase.auth.onAuthStateChange((_event, next) => setSession(next))

    // Returning a function from an effect is how you clean up. Without
    // this, every redraw would add another listener.
    return () => data.subscription.unsubscribe()
  }, [])

  // When someone signs in: take whatever is in the cloud. If they've
  // never saved, push what's on this device up instead.
  useEffect(() => {
    if (!session) return

    // Set to true if this effect is replaced before the answer arrives
    // (a fast sign out, say), so a late reply can't overwrite newer state.
    let cancelled = false

    loadPlanner(supabase, session.user.id).then((planner) => {
      if (cancelled) return

      if (!planner) {
        savePlanner(supabase, session.user.id, {
          tasks: tasks,
          templates: templates,
          skipped: skipped,
          collapsed: collapsed,
          areas: areas,
          entries: entries,
          activeTimer: activeTimer,
          away: away,
          settings: settings,
        })
        return
      }

      setTasks(planner.tasks)
      setTemplates(planner.templates)
      setSkipped(planner.skipped)
      setCollapsed(planner.collapsed)
      setAreas(planner.areas)
      setEntries(planner.entries)
      setActiveTimer(planner.activeTimer)
      setAway(planner.away)
      setSettings(planner.settings)
    })

    return () => {
      cancelled = true
    }
    // Only when the session changes. The lists are read as they are at
    // that moment, which is what we want: this is a one-off handover.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session])

  // Save to the cloud whenever anything changes, but not on every
  // keystroke: wait 800ms for things to settle. Each change cancels the
  // previous timer, so a burst of edits becomes one write.
  useEffect(() => {
    if (!session) return

    setSyncing(true)
    const timer = setTimeout(() => {
      savePlanner(supabase, session.user.id, {
        tasks: tasks,
        templates: templates,
        skipped: skipped,
        collapsed: collapsed,
        areas: areas,
        entries: entries,
        activeTimer: activeTimer,
        away: away,
        settings: settings,
      }).then(() => setSyncing(false))
    }, 800)

    return () => clearTimeout(timer)
  }, [session, tasks, templates, skipped, collapsed, areas, entries, activeTimer, away, settings])

  // The permission to touch your calendar, handed over by Google when you
  // connect. It lives on the session, and lasts about an hour.
  const calendarToken = session?.provider_token ?? null

  // Send changes to Google: work out the plan, carry it out, remember what
  // was sent. The wait lets a burst of edits settle into one round.
  useEffect(() => {
    if (!calendarToken) return

    const timer = setTimeout(async () => {
      const plan = planSync(sent, tasks)
      if (isEmptyPlan(plan)) return

      setSending(true)

      // The three functions, with the token already filled in, so
      // calendarSync.js never has to know about tokens.
      const api = {
        createEvent: (task, category) => createEvent(calendarToken, task, category),
        updateEvent: (eventId, task, category) =>
          updateEvent(calendarToken, eventId, task, category),
        deleteEvent: (eventId) => deleteEvent(calendarToken, eventId),
      }

      const result = await applyPlan(api, plan, sent, getCategory)

      setSent(result.sent)
      setFailures(result.failures)
      setSending(false)
    }, 1200)

    return () => clearTimeout(timer)
  }, [calendarToken, tasks, sent])

  // ---- changes made in Google Calendar, coming back ----
  //
  // Runs when the calendar is connected and whenever you come back to the
  // app, which is exactly when something may have changed over there.
  useEffect(() => {
    if (!calendarToken) return

    let active = true

    async function pull() {
      // The first time, look back a week. After that, only since the
      // last look. The moment is noted BEFORE asking, so anything that
      // changes while the request is in flight is caught next time.
      const since =
        loadSyncedAt() ?? new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString()
      const askedAt = new Date().toISOString()

      try {
        const events = await listChangedEvents(calendarToken, since)
        if (!active) return

        const result = applyIncoming(
          events,
          latest.current.tasks,
          latest.current.sent,
          signatureOf,
        )

        if (result.applied > 0) {
          setTasks(result.tasks)
          setSent(result.sent)
        }

        saveSyncedAt(askedAt)
      } catch (error) {
        console.error('Could not read from Google Calendar:', error.message)
      }
    }

    pull()

    // "focus" fires when you switch back to the tab or reopen the app.
    window.addEventListener('focus', pull)

    return () => {
      active = false
      window.removeEventListener('focus', pull)
    }
  }, [calendarToken])

  // The list of calendars you could mark as busy.
  useEffect(() => {
    if (!calendarToken) return

    let active = true

    listCalendars(calendarToken)
      .then((found) => active && setCalendars(found))
      .catch((error) => console.error('Could not list calendars:', error.message))

    return () => {
      active = false
    }
  }, [calendarToken])

  // What else is booked: lectures, meetings. Since Phase 12 these take
  // capacity too, and the Week screen shows all seven days, so a whole
  // week is fetched at a time: the Day screen's week and the Week
  // screen's week. The cache means moving back and forth asks Google once.
  const dayWeek = startOfWeek(selectedDay)
  const shownWeek = startOfWeek(weekDay)
  // Since Phase 14 the Month screen needs every week it touches (4 to 6).
  // Joined into one text so the effect below only reruns when it changes.
  const monthWeeks = tab === 'month' ? monthWeekStarts(monthDay).join(',') : ''

  useEffect(() => {
    if (!calendarToken || busyCalendars.length === 0) {
      setBusy([])
      return
    }

    // A new token (a new sign-in) starts a fresh cache.
    if (!busyCache.current || busyCache.current.token !== calendarToken) {
      busyCache.current = createBusyCache((calendarId, from, until) =>
        listRangeEvents(calendarToken, calendarId, from, until),
      )
      busyCache.current.token = calendarToken
    }

    let active = true
    // Each week once, whichever screens need it.
    const weeks = [
      ...new Set([dayWeek, shownWeek, ...(monthWeeks ? monthWeeks.split(',') : [])]),
    ]

    Promise.all(
      weeks.flatMap((week) =>
        busyCalendars.map((calendarId) => busyCache.current.week(calendarId, week)),
      ),
    ).then((lists) => {
      if (active) setBusy(toBusyBlocks(uniqueEvents(lists)))
    })

    return () => {
      active = false
    }
  }, [calendarToken, busyCalendars, dayWeek, shownWeek, monthWeeks, busyRefresh])

  // ---- Tasks ----

  // Saves the task form: a new task gets every field (TASK_DEFAULTS), an
  // edit changes only what the form sends. withDay keeps day and start in
  // step. Ticking "Done" in the form notes the moment, as the tick does.
  function saveTask(details, id) {
    if (id) {
      const before = tasks.find((task) => task.id === id)
      const doneChanged = details.status && details.status !== before.status
      updateTask(id, {
        ...details,
        ...(doneChanged ? { doneAt: details.status === 'done' ? toStart() : null } : {}),
      })
    } else {
      setTasks([
        ...tasks,
        withDay({ ...TASK_DEFAULTS, id: makeId(), status: 'todo', ...details }),
      ])
    }
    setForm(null)
  }

  // Changes some fields of one task and leaves the rest alone.
  function updateTask(id, changes) {
    setTasks((current) =>
      current.map((task) => (task.id === id ? withDay({ ...task, ...changes }) : task)),
    )
  }

  // Ticking notes the moment (doneAt), which Insights uses. Unticking
  // clears it again.
  function toggleTask(id) {
    const isDone = tasks.find((task) => task.id === id).status === 'done'
    updateTask(id, {
      status: isDone ? 'todo' : 'done',
      doneAt: isDone ? null : toStart(),
    })
  }

  // Shows "message. Undo" for a few seconds. The undo function puts back
  // whatever was removed; the toast closes either way.
  function offerUndo(message, undoIt) {
    setToast({
      message: message,
      actionLabel: 'Undo',
      onAction: () => {
        undoIt()
        setToast(null)
      },
    })
  }

  function deleteTask(id) {
    const index = tasks.findIndex((item) => item.id === id)
    if (index === -1) return
    const task = tasks[index]

    // Deleting a copy of a repeating thing means "not this day", not
    // "stop the rule". Note the day so it isn't made again.
    const day = dayOf(task)
    const key = task.templateId && day ? skipKey(task.templateId, day) : null
    if (key) setSkipped([...skipped, key])

    setTasks(tasks.filter((item) => item.id !== id))
    setForm(null)

    // Undo puts the task back where it was, and forgets the "skip".
    offerUndo(`Deleted ${task.title}.`, () => {
      setTasks((current) => putBack(current, task, index))
      if (key) setSkipped((current) => current.filter((item) => item !== key))
    })
  }

  // Moving to another day is the moment its chores are filled in.
  function goToDay(day) {
    setSelectedDay(day)
    setTasks((current) => fillChores(current, day, templates, skipped))
  }

  // ---- Events (one form for fixed events, weekly ones and time away) ----

  // Saves the Event form (lib/events.js turns its values into a record).
  // If an edit changes the KIND (a one-off made weekly, say), the old
  // record goes and a new one of the right kind takes its place.
  function saveEvent(values, target) {
    const area = areas.find((item) => item.id === values.areaId) ?? null
    const { kind, record } = eventRecord(values, area)
    const sameKind =
      (target?.type === 'task' && kind === 'oneoff') ||
      (target?.type === 'rule' && kind === 'weekly') ||
      (target?.type === 'away' && kind === 'away')

    let nextTasks = tasks
    let nextTemplates = templates
    let nextAway = away

    // Take the old record out when the kind changed.
    if (target && !sameKind) {
      if (target.type === 'task') nextTasks = nextTasks.filter((task) => task.id !== target.id)
      if (target.type === 'rule') {
        nextTemplates = nextTemplates.filter((rule) => rule.id !== target.id)
        nextTasks = dropFutureCopies(nextTasks, target.id, today)
      }
      if (target.type === 'away') nextAway = nextAway.filter((block) => block.id !== target.id)
    }

    if (kind === 'oneoff') {
      nextTasks =
        target && sameKind
          ? nextTasks.map((task) => (task.id === target.id ? withDay({ ...task, ...record }) : task))
          : [...nextTasks, withDay({ ...TASK_DEFAULTS, id: makeId(), status: 'todo', ...record })]
    }

    if (kind === 'weekly') {
      if (target && sameKind) {
        nextTemplates = nextTemplates.map((rule) => (rule.id === target.id ? { ...rule, ...record } : rule))
        // Copies from today on are made again to match the changed rule.
        nextTasks = dropFutureCopies(nextTasks, target.id, today)
      } else {
        nextTemplates = [...nextTemplates, { id: makeId(), ...record }]
      }
    }

    if (kind === 'away') {
      nextAway =
        target && sameKind
          ? nextAway.map((block) => (block.id === target.id ? { ...block, ...record } : block))
          : [...nextAway, { id: `w_${makeId()}`, ...record }]
    }

    setTemplates(nextTemplates)
    setAway(nextAway)
    // Fill in the days on screen, so a new weekly event shows at once.
    const onScreen = tab === 'day' ? [selectedDay] : weekDays(tab === 'week' ? weekDay : selectedDay)
    setTasks(fillDays(nextTasks, onScreen, nextTemplates, skipped))
    setForm(null)
  }

  // "Delete series": the rule goes, with its undone copies from today on.
  function deleteRule(id) {
    const index = templates.findIndex((rule) => rule.id === id)
    if (index === -1) return
    const rule = templates[index]
    const beforeTasks = tasks
    setTemplates(templates.filter((item) => item.id !== id))
    setTasks(dropFutureCopies(tasks, id, today))
    setForm(null)
    offerUndo(`Deleted the ${rule.title} series.`, () => {
      setTemplates((current) => putBack(current, rule, index))
      setTasks(beforeTasks)
    })
  }

  function deleteAway(id) {
    const index = away.findIndex((item) => item.id === id)
    if (index === -1) return
    const block = away[index]
    setAway(away.filter((item) => item.id !== id))
    setForm(null)
    offerUndo(`Deleted ${block.title}.`, () => setAway((current) => putBack(current, block, index)))
  }

  // ---- Planning ----

  function changeTab(next) {
    setTab(next)
    // Writing the address adds a step to the browser's history, so the
    // back button returns to the previous screen.
    window.location.hash = next
  }

  // "Place on…", "Pull in a task" and dropping a task on a day. A task
  // that had a time keeps it on the new day; one without goes in as
  // "any time".
  function placeTask(id, day) {
    const task = tasks.find((item) => item.id === id)
    if (!task) return
    const time = timeOf(task)
    updateTask(id, time ? { start: `${day}T${time}`, day: day } : placeOn(day))
  }

  // Dragged back to To place: no day, no time.
  function unplaceTask(id) {
    updateTask(id, { start: null, day: null })
  }

  function halveTask(id) {
    updateTask(id, halved(tasks.find((task) => task.id === id)))
  }

  // Dropping is deleting, with a few seconds to change your mind.
  function dropTask(id) {
    const index = tasks.findIndex((task) => task.id === id)
    if (index === -1) return
    const task = tasks[index]
    setTasks(tasks.filter((item) => item.id !== id))
    offerUndo(`Dropped ${task.title}.`, () => setTasks((current) => putBack(current, task, index)))
  }

  // The answer to the morning question. Either way, it's not asked again
  // today.
  function answerRollover(move) {
    if (move) setTasks((current) => rollOver(current, today))
    setRolloverAsked(today)
    saveRolloverAsked(today)
  }

  // From another screen: open that day on the Day screen.
  function openDay(day) {
    goToDay(day)
    changeTab('day')
  }

  // ---- The pop-up ----

  function openForm(next) {
    setForm(next)
  }

  // Which form a click on a block opens. A fixed one-off opens the Event
  // form; a copy of a weekly event opens its series; anything else is a
  // task. Busy events from your calendars can't be edited here.
  function editItem(item, day) {
    if (item.external) return
    if (item.templateId) {
      const rule = templates.find((template) => template.id === item.templateId)
      if (rule?.fixed) {
        return openForm({ kind: 'event', target: { type: 'rule', id: rule.id, day: dayOf(item) ?? day, taskId: item.id } })
      }
    }
    if (item.fixed) return openForm({ kind: 'event', target: { type: 'task', id: item.id } })
    openForm({ kind: 'task', target: { type: 'task', id: item.id } })
  }

  // ---- The timer ----

  // Every timer change goes through here: keep the new timer and entries,
  // and say so when a too-short run was thrown away.
  function applyTimer(result) {
    setActiveTimer(result.state.activeTimer)
    setEntries(result.state.entries)
    if (result.discarded) {
      setToast({ message: 'Under a minute, so it wasn’t saved.' })
    }
  }

  function startTask(task) {
    applyTimer(startTimer({ activeTimer: activeTimer, entries: entries }, timerFor(task)))
  }

  function stopRunning() {
    applyTimer(stopTimer({ activeTimer: activeTimer, entries: entries }))
  }

  // Restarts whatever was tracked most recently.
  function resumeLast() {
    const last = lastEntry(entries)
    if (!last) return
    applyTimer(startTimer({ activeTimer: activeTimer, entries: entries }, last))
  }

  function logTaskAsPlanned(task) {
    setEntries([...entries, logAsPlanned(task)])
  }

  // Saves the Log time form: a new entry, or changes to one.
  function saveEntry(details, id) {
    const area = areas.find((item) => item.id === details.areaId) ?? null
    const editing = id ? entries.find((entry) => entry.id === id) : null

    const entry = {
      id: editing?.id ?? `e_${makeId()}`,
      taskId: editing?.taskId ?? null,
      areaId: details.areaId,
      // The category is copied in now, so the entry still counts if its
      // Area or task goes away later.
      categoryId: area?.categoryId ?? editing?.categoryId ?? DEFAULT_CATEGORY_ID,
      label: details.label || area?.name || 'Time',
      start: details.start,
      end: details.end,
      source: editing?.source ?? 'manual',
    }

    setEntries(editing ? entries.map((item) => (item.id === editing.id ? entry : item)) : [...entries, entry])
    setForm(null)
  }

  // Deleting an entry, with a few seconds to change your mind.
  function deleteEntry(id) {
    const index = entries.findIndex((item) => item.id === id)
    if (index === -1) return
    const entry = entries[index]
    setEntries(entries.filter((item) => item.id !== id))
    setForm(null)
    offerUndo(`Deleted ${entry.label}.`, () => setEntries((current) => putBack(current, entry, index)))
  }

  // What every block needs to know about the timer.
  const timerActions = {
    runningTaskId: activeTimer?.taskId ?? null,
    onStart: startTask,
    onStop: stopRunning,
    canLogAsPlanned: (task) => canLogAsPlanned(task, entries),
    onLogAsPlanned: logTaskAsPlanned,
  }

  // ---- Areas ----

  function saveArea(details, id) {
    setAreas(id ? updateArea(areas, id, details) : [...areas, createArea(details, `a_${makeId()}`)])
    setForm(null)
  }

  function changeArea(id, changes) {
    setAreas(updateArea(areas, id, changes))
  }

  // Archives an Area that's in use, deletes one that isn't (areas.js).
  function deleteArea(id) {
    const index = areas.findIndex((area) => area.id === id)
    if (index === -1) return
    const area = areas[index]
    const next = removeArea(areas, id, tasks, entries)
    const archived = next.length === areas.length

    setAreas(next)
    setForm(null)
    offerUndo(archived ? `Archived ${area.name}.` : `Deleted ${area.name}.`, () =>
      // Put back exactly as it was: un-archived, or returned to the list.
      setAreas((current) =>
        current.some((item) => item.id === id)
          ? current.map((item) => (item.id === id ? area : item))
          : putBack(current, area, index),
      ),
    )
  }

  // Old plain chores (Areas and settings): stop one.
  function deleteChoreRule(id) {
    const index = templates.findIndex((template) => template.id === id)
    if (index === -1) return
    const rule = templates[index]
    setTemplates(templates.filter((item) => item.id !== id))
    offerUndo(`Deleted the ${rule.title} rule.`, () => setTemplates((current) => putBack(current, rule, index)))
  }

  // ---- Data ----

  // Everything that makes up the planner, as cloud.js saves it.
  function currentPlanner() {
    return {
      tasks: tasks,
      templates: templates,
      skipped: skipped,
      collapsed: collapsed,
      areas: areas,
      entries: entries,
      activeTimer: activeTimer,
      away: away,
      settings: settings,
    }
  }

  function setPlanner(planner) {
    setTasks(planner.tasks)
    setTemplates(planner.templates)
    setSkipped(planner.skipped)
    setCollapsed(planner.collapsed)
    setAreas(planner.areas)
    setEntries(planner.entries)
    setActiveTimer(planner.activeTimer)
    setAway(planner.away)
    setSettings(planner.settings)
  }

  // Replaces everything with an import. The old planner is kept for the
  // Undo, so a wrong paste costs nothing if you're quick.
  function importPlanner(planner) {
    const before = currentPlanner()
    setPlanner(planner)
    offerUndo(`Imported ${describePlanner(planner)}.`, () => setPlanner(before))
  }

  // "Start empty": everything goes, with an Undo.
  function clearPlanner() {
    const before = currentPlanner()
    setPlanner(fromPlanner({ settings: settings }))
    offerUndo('Cleared. Start by adding your Areas.', () => setPlanner(before))
  }

  // ---- What the screens show ----

  // Lectures and meetings are judged by the same overlap rule as tasks:
  // they're simply added to the list handed to it.
  const conflicts = conflictsById([...tasks, ...busy])
  const toPlace = toPlaceList(tasks)
  const context = { tasks: tasks, busy: busy, settings: settings, away: away }
  const selectedSummary = daySummary(selectedDay, context)

  // The morning question: only when rollover is on, there's something to
  // move, and it hasn't been answered today.
  const rolloverCount =
    settings.rolloverEnabled && rolloverAsked !== today ? rolloverCandidates(tasks, today).length : 0

  // Nothing at all yet: show the welcome card.
  const isEmptyPlanner =
    areas.length === 0 && tasks.length === 0 && templates.length === 0 && entries.length === 0

  // The small notes beside each tab in the rail: where each screen is.
  const shortMonth = (day) => new Date(`${day}T12:00`).toLocaleDateString('en-GB', { month: 'short' })
  const quarter = quarterRange(quarterDay)
  const notes = {
    quarter: `${shortMonth(quarter.start)}–${shortMonth(addDays(quarter.end, -1))}`,
    month: shortMonth(monthDay),
    week: `W${isoWeek(weekDay)}`,
    day: formatShortDay(selectedDay).split(' ').slice(0, 2).join(' '),
    tasks: `${showCounts(tasks).open} open`,
  }
  const saved = !isConfigured || !session ? 'Saved on this device only' : syncing ? 'Saving…' : 'Saved to your account'

  // The day's time entries, and how much was tracked (running timer too).
  const dayEntries = entriesOn(selectedDay, entries)
  const trackedToday =
    dayEntries.reduce((sum, entry) => sum + entryMinutes(entry), 0) / 60 +
    (activeTimer && toStart(new Date(activeTimer.startedAt)).slice(0, 10) === selectedDay
      ? elapsedSeconds(activeTimer) / 3600
      : 0)

  const signIn = () =>
    supabase.auth.signInWithOAuth({
      provider: 'google',
      // Come back to the page you're on, wherever it's running.
      options: { redirectTo: window.location.origin },
    })

  return (
    <div className="shell">
      <Rail tab={tab} notes={notes} saved={saved} onChange={changeTab} />

      <main className="main">
        {/* Sticky: what's running stays in view on every screen. */}
        <NowBar
          timer={activeTimer}
          areas={areas}
          last={lastEntry(entries)}
          onStop={stopRunning}
          onResume={resumeLast}
          onLogTime={() => openForm({ kind: 'log', day: tab === 'day' ? selectedDay : today })}
          onAdd={() => openForm({ kind: 'task', day: tab === 'day' ? selectedDay : '' })}
        />

        {rolloverCount > 0 && (
          <RolloverPrompt count={rolloverCount} onMove={() => answerRollover(true)} onDismiss={() => answerRollover(false)} />
        )}

        {/* A brand-new planner starts here rather than with empty screens. */}
        {isEmptyPlanner && tab !== 'areas' && (
          <Welcome
            onAddAreas={() => openForm({ kind: 'area' })}
            onAddTask={() => openForm({ kind: 'task', day: '' })}
          />
        )}

        {tab === 'quarter' && (
          <QuarterView
            quarterDay={quarterDay}
            today={today}
            tasks={tasks}
            areas={areas}
            entries={entries}
            away={away}
            settings={settings}
            onShiftQuarter={(amount) => setQuarterDay(shiftMonth(quarterRange(quarterDay).start, amount * 3))}
            onThisQuarter={() => setQuarterDay(today)}
            onChangeArea={changeArea}
            onEditArea={(id) => openForm({ kind: 'area', target: { type: 'area', id: id } })}
          />
        )}

        {tab === 'month' && (
          <MonthView
            monthDay={monthDay}
            today={today}
            // Real tasks plus previews of the month's weekly chores and
            // lectures, so their hours count without being saved.
            tasks={[...tasks, ...previewChores(templates, monthDays(monthDay), tasks, skipped)]}
            busy={busy}
            areas={areas}
            entries={entries}
            settings={settings}
            away={away}
            onShiftMonth={(amount) => setMonthDay(shiftMonth(monthDay, amount))}
            onThisMonth={() => setMonthDay(today)}
            onOpenDay={openDay}
            onChangeBudget={(id, hours) => changeArea(id, { monthlyBudgetHours: hours })}
          />
        )}

        {tab === 'week' && (
          <WeekView
            weekDay={weekDay}
            today={today}
            tasks={tasks}
            busy={busy}
            areas={areas}
            settings={settings}
            away={away}
            conflicts={conflicts}
            toPlace={toPlace}
            timer={timerActions}
            onShiftWeek={(amount) => setWeekDay(addDays(weekDay, amount * 7))}
            onThisWeek={() => setWeekDay(today)}
            onOpenDay={openDay}
            onEdit={(item) => editItem(item)}
            onEditAway={(block) => openForm({ kind: 'event', target: { type: 'away', id: block.id } })}
            onNewTask={() => openForm({ kind: 'task', day: '' })}
            onPlace={placeTask}
            onHalve={halveTask}
            onDrop={dropTask}
            onDropOnDay={placeTask}
            onUnplace={unplaceTask}
          />
        )}

        {tab === 'day' && (
          <DayView
            day={selectedDay}
            today={today}
            items={itemsOn(selectedDay, tasks, busy)}
            areas={areas}
            templates={templates}
            conflicts={conflicts}
            summary={selectedSummary}
            markers={dayMarkers(tasks, conflicts)}
            entries={dayEntries}
            trackedHours={trackedToday}
            toPlace={toPlace}
            timer={timerActions}
            onSelectDay={goToDay}
            onShiftDay={(amount) => goToDay(addDays(selectedDay, amount))}
            onToday={() => goToDay(today)}
            // Moving a week keeps the same weekday: Wednesday to Wednesday.
            onShiftWeek={(amount) => goToDay(addDays(selectedDay, amount * 7))}
            onEdit={(item) => editItem(item, selectedDay)}
            onEditAway={(block) => openForm({ kind: 'event', target: { type: 'away', id: block.id } })}
            onToggle={toggleTask}
            onNew={(kind, day) => openForm({ kind: kind, day: day })}
            onPullIn={placeTask}
            onEditEntry={(id) => openForm({ kind: 'log', target: { type: 'entry', id: id } })}
          />
        )}

        {tab === 'tasks' && (
          <AllTasksView
            tasks={tasks}
            areas={areas}
            today={today}
            onEdit={(task) => editItem(task)}
            onToggle={toggleTask}
            onNew={() => openForm({ kind: 'task', day: '' })}
          />
        )}

        {tab === 'insights' && (
          <InsightsView
            period={insightsPeriod}
            today={today}
            tasks={tasks}
            areas={areas}
            entries={entries}
            activeTimer={activeTimer}
            onChangePeriod={setInsightsPeriod}
          />
        )}

        {tab === 'areas' && (
          <SettingsView
            areas={areas}
            tasks={tasks}
            entries={entries}
            templates={templates}
            settings={settings}
            activeCount={activeCount(areas)}
            account={{
              isConfigured: isConfigured,
              session: session,
              syncing: syncing,
              onSignIn: signIn,
              onSignOut: () => supabase.auth.signOut(),
            }}
            calendar={{
              session: session,
              token: calendarToken,
              failures: failures,
              sending: sending,
              calendars: calendars,
              chosen: busyCalendars,
              onToggle: (id) =>
                setBusyCalendars(
                  busyCalendars.includes(id) ? busyCalendars.filter((item) => item !== id) : [...busyCalendars, id],
                ),
              onConnect: () =>
                supabase.auth.signInWithOAuth({
                  provider: 'google',
                  options: {
                    scopes: CALENDAR_SCOPES,
                    // Ask Google to show the permission screen even if
                    // you've approved before, so connecting always connects.
                    queryParams: { access_type: 'offline', prompt: 'consent' },
                    redirectTo: window.location.origin,
                  },
                }),
            }}
            onEditArea={(id) => openForm({ kind: 'area', target: { type: 'area', id: id } })}
            onAddArea={() => openForm({ kind: 'area' })}
            onRestoreArea={(id) => changeArea(id, { archived: false })}
            onChangeSettings={setSettings}
            onDeleteRule={deleteChoreRule}
            getExport={() => exportPlanner(currentPlanner())}
            onImport={importPlanner}
            onClear={clearPlanner}
          />
        )}
      </main>

      {form && (
        <Editor
          // A fresh pop-up for each thing opened.
          key={JSON.stringify(form)}
          form={form}
          data={{
            tasks: tasks,
            allTasks: [...tasks, ...busy],
            templates: templates,
            away: away,
            entries: entries,
            areas: areas,
            today: today,
          }}
          actions={{
            saveTask: saveTask,
            deleteTask: deleteTask,
            saveEvent: saveEvent,
            deleteRule: deleteRule,
            deleteAway: deleteAway,
            saveEntry: saveEntry,
            deleteEntry: deleteEntry,
            saveArea: saveArea,
            deleteArea: deleteArea,
            areaInUse: (id) => isInUse(id, tasks, entries),
          }}
          onClose={() => setForm(null)}
        />
      )}

      {toast && <Toast message={toast.message} actionLabel={toast.actionLabel} onAction={toast.onAction} />}
    </div>
  )
}

export default App
