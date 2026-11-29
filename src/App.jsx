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

  Since Phase 15 there's a Quarter screen (triage, a timeline, outcomes;
  folded into the bottom of the Month screen after v3.0),
  and away blocks can be added in the Areas panel.

  After v3.0, the Areas rework: Areas come in two levels and each picks
  its colour, Google calendar and title prefix; tasks and events are one
  thing (with a Fixed switch, and Repeats); events from the calendars you
  enable show here and can be edited; and time tracking is gone (Insights
  counts the tasks you tick off, lib/done.js).
*/

import { useEffect, useRef, useState } from 'react'
import AllTasksView from './components/AllTasksView.jsx'
import DayView from './components/DayView.jsx'
import Editor from './components/Editor.jsx'
import InsightsView from './components/InsightsView.jsx'
import MonthView from './components/MonthView.jsx'
import Rail from './components/Rail.jsx'
import RolloverPrompt from './components/RolloverPrompt.jsx'
import SettingsView from './components/SettingsView.jsx'
import Toast from './components/Toast.jsx'
import TopBar from './components/TopBar.jsx'
import WeekView from './components/WeekView.jsx'
import Welcome from './components/Welcome.jsx'
import { DEFAULT_TAB, TABS } from './config.js'
import { showCounts } from './lib/allTasks.js'
import { activeCount, calendarOf, childrenOf, createArea, findArea, isInUse, liveAreas, removeArea, updateArea } from './lib/areas.js'
import { toBusyBlocks } from './lib/busy.js'
import { createBusyCache, uniqueEvents } from './lib/busyCache.js'
import { describePlanner, exportPlanner } from './lib/backup.js'
import { daySummary } from './lib/capacity.js'
import { monthWeekStarts, shiftMonth } from './lib/month.js'
import { halved, itemsOn, placeOn, toPlaceList } from './lib/planning.js'
import { dropFutureCopies, recordFrom } from './lib/events.js'
import { doneEntries } from './lib/done.js'
import { rollOver, rolloverCandidates } from './lib/rollover.js'
import { putBack } from './lib/undo.js'
import { applyPlan, isEmptyPlan, planSync, writtenCalendars } from './lib/calendarSync.js'
import { fromPlanner, loadPlanner, savePlanner } from './lib/cloud.js'
import { conflictsById } from './lib/conflicts.js'
import {
  createEvent,
  deleteEvent,
  listCalendars,
  listChangedEvents,
  listRangeEvents,
  moveEvent,
  patchEvent,
  updateEvent,
} from './lib/googleCalendar.js'
import { applyIncoming } from './lib/incoming.js'
import { missingTasks, previewChores, skipKey } from './lib/recurring.js'
import { isConfigured, supabase } from './lib/supabase.js'
import {
  addDays,
  formatShortDay,
  isoWeek,
  makeStart,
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
  loadSettings,
  saveAreas,
  saveAway,
  saveSettings,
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

// Screens that were folded into another: an old #quarter link (or a saved
// tab) opens the Month, which now holds the quarter's Areas.
const MOVED_TABS = { quarter: 'month' }

// The screen an id names, if it's one that exists.
function knownTab(id) {
  const current = MOVED_TABS[id] ?? id
  return TABS.some((tab) => tab.id === current && tab.ready) ? current : null
}

// Which screen to open on: the address says (#week), otherwise the last
// one you used, otherwise the Day screen.
function initialTab() {
  return knownTab(window.location.hash.replace('#', '')) ?? knownTab(loadTab()) ?? DEFAULT_TAB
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
  // What's in the calendars you enabled, as Google sent it (each event
  // tagged with its calendar), and which calendars those are.
  const [busyEvents, setBusyEvents] = useState([])
  const [calendars, setCalendars] = useState([])
  const [busyCalendars, setBusyCalendars] = useState(() => loadBusyCalendars())
  // The things you're involved in, the planner's settings, and time away.
  const [areas, setAreas] = useState(() => loadAreas())
  const [settings, setSettings] = useState(() => loadSettings())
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
      const id = knownTab(window.location.hash.replace('#', ''))
      if (id) setTab(id)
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
  const latest = useRef({ tasks: tasks, sent: sent, areas: areas })

  useEffect(() => {
    latest.current = { tasks: tasks, sent: sent, areas: areas }
  }, [tasks, sent, areas])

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
        away: away,
        settings: settings,
      }).then(() => setSyncing(false))
    }, 800)

    return () => clearTimeout(timer)
  }, [session, tasks, templates, skipped, collapsed, areas, away, settings])

  // The permission to touch your calendar, handed over by Google when you
  // connect. It lives on the session, and lasts about an hour.
  const calendarToken = session?.provider_token ?? null

  // Send changes to Google: work out the plan, carry it out, remember what
  // was sent. The wait lets a burst of edits settle into one round.
  useEffect(() => {
    if (!calendarToken) return

    const timer = setTimeout(async () => {
      // Each task goes to its Area's calendar, in its colour, with its
      // prefix (calendarSync.js lookFor).
      const plan = planSync(sent, tasks, areas)
      if (isEmptyPlan(plan)) return

      setSending(true)

      // The three functions, with the token already filled in, so
      // calendarSync.js never has to know about tokens.
      const api = {
        createEvent: (calendarId, task, look) => createEvent(calendarToken, calendarId, task, look),
        updateEvent: (calendarId, eventId, task, look) => updateEvent(calendarToken, calendarId, eventId, task, look),
        deleteEvent: (calendarId, eventId) => deleteEvent(calendarToken, calendarId, eventId),
      }

      // finally: whatever goes wrong, "Sending…" always clears. An
      // unexpected error counts as one failure, so the rail offers
      // Reconnect instead of spinning forever.
      try {
        const result = await applyPlan(api, plan, sent)
        setSent(result.sent)
        setFailures(result.failures)
      } catch (error) {
        console.error('Could not send to Google Calendar:', error.message)
        setFailures((count) => Math.max(count, 1))
      } finally {
        setSending(false)
      }
    }, 1200)

    return () => clearTimeout(timer)
  }, [calendarToken, tasks, sent, areas])

  // ---- changes made in Google Calendar, coming back ----
  //
  // Runs when the calendar is connected and whenever you come back to the
  // app, which is exactly when something may have changed over there.
  // Every calendar Dagen writes to is read: the main one, and any an Area
  // sends to.
  const watched = writtenCalendars(areas).join('\n')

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
        const lists = await Promise.all(
          watched.split('\n').map((calendarId) => listChangedEvents(calendarToken, calendarId, since)),
        )
        if (!active) return

        const result = applyIncoming(lists.flat(), latest.current.tasks, latest.current.sent, latest.current.areas)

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
  }, [calendarToken, watched])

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
      setBusyEvents([])
      return
    }

    // A new token (a new sign-in) starts a fresh cache.
    if (!busyCache.current || busyCache.current.token !== calendarToken) {
      // Each event is tagged with its calendar, so it can be coloured by
      // the Area linked to that calendar, and edited.
      busyCache.current = createBusyCache((calendarId, from, until) =>
        listRangeEvents(calendarToken, calendarId, from, until).then((events) =>
          events.map((event) => ({ ...event, calendarId: calendarId })),
        ),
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
      if (active) setBusyEvents(uniqueEvents(lists))
    })

    return () => {
      active = false
    }
  }, [calendarToken, busyCalendars, dayWeek, shownWeek, monthWeeks, busyRefresh])

  // ---- Tasks ----

  // Saves the one Task form (lib/events.js turns its values into a task
  // or a repeating rule). An edit that changes the KIND (a task made to
  // repeat, a series made one-off) takes the old record out and puts a new
  // one of the right kind in. Ticking "Done" in the form notes the moment,
  // as the tick does.
  function saveItem(values, target) {
    if (target?.type === 'calendar') return saveCalendarEvent(values, target.block)

    const { kind, record } = recordFrom(values)
    let nextTasks = tasks
    let nextTemplates = templates

    if (target?.type === 'task' && kind === 'task') {
      const before = tasks.find((task) => task.id === target.id)
      const doneChanged = record.status !== before.status
      nextTasks = tasks.map((task) =>
        task.id === target.id
          ? withDay({ ...task, ...record, ...(doneChanged ? { doneAt: record.status === 'done' ? toStart() : null } : {}) })
          : task,
      )
    } else {
      // A task that now repeats: the task goes, a rule takes its place.
      if (target?.type === 'task') nextTasks = nextTasks.filter((task) => task.id !== target.id)

      // A series: its undone copies from today on go, and are made again
      // from the changed rule as days are opened (or not at all, if it no
      // longer repeats).
      if (target?.type === 'rule') {
        nextTasks = dropFutureCopies(nextTasks, target.id, today)
        nextTemplates =
          kind === 'rule'
            ? nextTemplates.map((rule) => (rule.id === target.id ? { ...rule, ...record } : rule))
            : nextTemplates.filter((rule) => rule.id !== target.id)
      }

      if (kind === 'task') {
        nextTasks = [
          ...nextTasks,
          withDay({ ...TASK_DEFAULTS, id: makeId(), ...record, doneAt: record.status === 'done' ? toStart() : null }),
        ]
      }
      if (kind === 'rule' && target?.type !== 'rule') nextTemplates = [...nextTemplates, { id: makeId(), ...record }]
    }

    setTemplates(nextTemplates)
    // Fill in the days on screen, so a new repeating task shows at once.
    const onScreen = tab === 'day' ? [selectedDay] : weekDays(tab === 'week' ? weekDay : selectedDay)
    setTasks(fillDays(nextTasks, onScreen, nextTemplates, skipped))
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

  // ---- Events from your Google calendars ----
  //
  // Edited in the same form as a task. The title and time go back to
  // Google as they are; a new Area whose calendar is different moves the
  // event there. Then the calendars are read again.
  function refreshCalendars() {
    busyCache.current?.clear()
    setBusyRefresh((count) => count + 1)
  }

  async function saveCalendarEvent(values, block) {
    setForm(null)
    if (!calendarToken) return setToast({ message: 'Sign in with Google again to change your calendar.' })
    const areaId = values.areaId || null
    try {
      await patchEvent(calendarToken, block.calendarId, block.eventId, {
        title: values.title.trim(),
        start: makeStart(values.day, values.time),
        durationMin: Math.round(Number(values.hours) * 60),
      })
      const area = findArea(areas, areaId)
      const destination = area ? calendarOf(areas, area) : null
      if (area && areaId !== block.areaId && destination !== block.calendarId) {
        await moveEvent(calendarToken, block.calendarId, block.eventId, destination)
      }
      setToast({ message: `Saved ${values.title.trim()} in Google Calendar.` })
    } catch (error) {
      console.error('Could not change a calendar event:', error.message)
      setToast({ message: 'Couldn’t change it in Google Calendar. Try Reconnect.' })
    }
    refreshCalendars()
  }

  async function deleteCalendarEvent(block) {
    setForm(null)
    if (!calendarToken) return setToast({ message: 'Sign in with Google again to change your calendar.' })
    try {
      await deleteEvent(calendarToken, block.calendarId, block.eventId)
      setToast({ message: `Deleted ${block.title}. It stays in Google Calendar's bin for 30 days.` })
    } catch (error) {
      console.error('Could not delete a calendar event:', error.message)
      setToast({ message: 'Couldn’t delete it in Google Calendar. Try Reconnect.' })
    }
    refreshCalendars()
  }

  // "Delete series" (or stopping it in settings): the rule goes, with its
  // undone copies from today on.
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

  // ---- Time away ----

  function saveAwayBlock(details, id) {
    setAway(id ? away.map((block) => (block.id === id ? { ...block, ...details } : block)) : [...away, { id: `w_${makeId()}`, ...details }])
    setForm(null)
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

  // Which form a click on a block opens. An event from a Google calendar
  // opens as one; a copy of a FIXED repeating task opens its series (a
  // lecture moves for good, not for one week); anything else, a copy of a
  // flexible series included, opens just that task.
  function editItem(item, day) {
    if (item.external) return openForm({ kind: 'task', target: { type: 'calendar', block: item } })
    const rule = item.templateId ? templates.find((template) => template.id === item.templateId) : null
    if (rule?.fixed) {
      return openForm({ kind: 'task', target: { type: 'rule', id: rule.id, day: dayOf(item) ?? day, taskId: item.id } })
    }
    openForm({ kind: 'task', target: { type: 'task', id: item.id } })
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
    const area = findArea(areas, id)
    if (!area) return
    const before = areas
    const next = removeArea(areas, id, tasks, templates)
    const archived = next.length === areas.length

    setAreas(next)
    setForm(null)
    // Undo puts back the whole list as it was (sub-areas went too).
    offerUndo(archived ? `Archived ${area.name}.` : `Deleted ${area.name}.`, () => setAreas(before))
  }

  // Where you dragged a box on the Areas canvas.
  function moveNode(nodeId, position) {
    setSettings((current) => ({
      ...current,
      canvas: { ...current.canvas, [nodeId]: { x: Math.round(position.x), y: Math.round(position.y) } },
    }))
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

  // Events from the calendars you enabled, in the colour of the Area that
  // sends to that calendar (a top-level one first). The main calendar
  // has no Area unless one names it.
  const areaForCalendar = (calendarId) => {
    const named = liveAreas(areas).filter((area) => area.calendarId === calendarId)
    return (named.find((area) => !area.parentId) ?? named[0])?.id ?? null
  }
  const busy = toBusyBlocks(busyEvents, areaForCalendar)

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
  const isEmptyPlanner = areas.length === 0 && tasks.length === 0 && templates.length === 0

  // The small notes beside each tab in the rail: where each screen is.
  const shortMonth = (day) => new Date(`${day}T12:00`).toLocaleDateString('en-GB', { month: 'short' })
  const notes = {
    month: shortMonth(monthDay),
    week: `W${isoWeek(weekDay)}`,
    day: formatShortDay(selectedDay).split(' ').slice(0, 2).join(' '),
    tasks: `${showCounts(tasks).open} open`,
  }

  // One Google sign-in for both: your account (Supabase) and Google
  // Calendar. Asking for the calendar permission every time means signing
  // in always connects the calendar too, and Reconnect is the same click.
  const signIn = () =>
    supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        scopes: CALENDAR_SCOPES,
        // Ask Google for the permission screen even if you've approved
        // before, so signing in always hands over a fresh calendar token.
        queryParams: { access_type: 'offline', prompt: 'consent' },
        // Come back to the page you're on, wherever it's running.
        redirectTo: window.location.origin,
      },
    })

  // What the account box shows, at the bottom of the rail and in settings.
  const account = {
    isConfigured: isConfigured,
    session: session,
    calendarConnected: Boolean(calendarToken),
    syncing: syncing,
    sending: sending,
    failures: failures,
    onSignIn: signIn,
    onSignOut: () => supabase.auth.signOut(),
  }

  return (
    <div className="shell">
      <Rail tab={tab} notes={notes} areas={areas} account={account} onChange={changeTab} />

      <main className="main">
        {/* Sticky: + Add stays in view on every screen. */}
        <TopBar onAdd={() => openForm({ kind: 'task', day: tab === 'day' ? selectedDay : '' })} />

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

        {tab === 'month' && (
          <MonthView
            monthDay={monthDay}
            today={today}
            // Real tasks plus previews of the month's weekly chores and
            // lectures, so their hours count without being saved.
            tasks={[...tasks, ...previewChores(templates, monthDays(monthDay), tasks, skipped)]}
            busy={busy}
            areas={areas}
            entries={doneEntries(tasks)}
            settings={settings}
            away={away}
            onShiftMonth={(amount) => setMonthDay(shiftMonth(monthDay, amount))}
            onThisMonth={() => setMonthDay(today)}
            onOpenDay={openDay}
            onChangeBudget={(id, hours) => changeArea(id, { monthlyBudgetHours: hours })}
            onChangeArea={changeArea}
            onEditArea={(id) => openForm({ kind: 'area', target: { type: 'area', id: id } })}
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
            onShiftWeek={(amount) => setWeekDay(addDays(weekDay, amount * 7))}
            onThisWeek={() => setWeekDay(today)}
            onOpenDay={openDay}
            onEdit={(item) => editItem(item)}
            onEditAway={(block) => openForm({ kind: 'away', target: { type: 'away', id: block.id } })}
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
            toPlace={toPlace}
            onSelectDay={goToDay}
            onShiftDay={(amount) => goToDay(addDays(selectedDay, amount))}
            onToday={() => goToDay(today)}
            // Moving a week keeps the same weekday: Wednesday to Wednesday.
            onShiftWeek={(amount) => goToDay(addDays(selectedDay, amount * 7))}
            onEdit={(item) => editItem(item, selectedDay)}
            onEditAway={(block) => openForm({ kind: 'away', target: { type: 'away', id: block.id } })}
            onToggle={toggleTask}
            onNew={(kind, day) => openForm({ kind: kind, day: day })}
            onPullIn={placeTask}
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
            onChangePeriod={setInsightsPeriod}
          />
        )}

        {tab === 'areas' && (
          <SettingsView
            areas={areas}
            tasks={tasks}
            templates={templates}
            away={away}
            settings={settings}
            activeCount={activeCount(areas)}
            account={account}
            calendar={{
              connected: Boolean(calendarToken),
              calendars: calendars,
              chosen: busyCalendars,
              onToggle: (id) =>
                setBusyCalendars(
                  busyCalendars.includes(id) ? busyCalendars.filter((item) => item !== id) : [...busyCalendars, id],
                ),
            }}
            onEditArea={(id) => openForm({ kind: 'area', target: { type: 'area', id: id } })}
            onAddArea={() => openForm({ kind: 'area' })}
            onAddSubArea={(parentId) => openForm({ kind: 'area', parentId: parentId })}
            onRestoreArea={(id) => changeArea(id, { archived: false })}
            onChangeArea={changeArea}
            onMoveNode={moveNode}
            onProblem={(message) => setToast({ message: message })}
            onChangeSettings={setSettings}
            onEditRule={(rule) => openForm({ kind: 'task', target: { type: 'rule', id: rule.id, day: rule.startDay ?? today } })}
            onDeleteRule={deleteRule}
            onAddAway={() => openForm({ kind: 'away', day: today })}
            onEditAway={(id) => openForm({ kind: 'away', target: { type: 'away', id: id } })}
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
            areas: areas,
            calendars: calendars,
            today: today,
          }}
          actions={{
            saveItem: saveItem,
            deleteTask: deleteTask,
            deleteRule: deleteRule,
            deleteCalendarEvent: deleteCalendarEvent,
            saveAway: saveAwayBlock,
            deleteAway: deleteAway,
            saveArea: saveArea,
            deleteArea: deleteArea,
            // Deleting takes the sub-areas too, so any of them in use counts.
            areaInUse: (id) => [id, ...childrenOf(areas, id).map((area) => area.id)].some((areaId) => isInUse(areaId, tasks, templates)),
          }}
          onClose={() => setForm(null)}
        />
      )}

      {toast && <Toast message={toast.message} actionLabel={toast.actionLabel} onAction={toast.onAction} />}
    </div>
  )
}

export default App
