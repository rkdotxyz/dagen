/*
  areaGraph.js — the Areas canvas as boxes and lines.

  The canvas (AreasCanvas.jsx) shows three columns:
    top-level Areas · their sub-areas · your Google calendars
  with lines for "is a sub-area of" (Area → sub-area) and "sends to"
  (Area → calendar). Drawing a line is how you change things:

    Area  → calendar   the Area's tasks go to that calendar
    Area  → Area       the second becomes a sub-area of the first
                       (only two levels: see canNest in areas.js)

  and deleting a line undoes it. Boxes you drag keep their place
  (settings.canvas); the rest are laid out in columns.

  Plain functions, so the rules can be tested without drawing anything.
*/

import { MAIN_CALENDAR } from '../config.js'
import { calendarOf, canNest, childrenOf, findArea, hexOf, liveAreas, topAreas } from './areas.js'

export const COLUMN_X = { top: 0, sub: 300, calendar: 620 }
const ROW_GAP = 76

// Node ids say what they are, so a line's ends can be read back.
export const areaNodeId = (id) => `area:${id}`
export const calendarNodeId = (id) => `cal:${id}`

export function readNodeId(nodeId) {
  const [kind, ...rest] = nodeId.split(':')
  return { kind: kind === 'cal' ? 'calendar' : 'area', id: rest.join(':') }
}

// The calendars that can be linked: your main one first, then the ones
// Dagen may write to, plus any an Area already uses. Without Google, just
// "Main calendar".
export function linkableCalendars(calendars, areas) {
  const main = { id: MAIN_CALENDAR, name: 'Main calendar' }
  const others = calendars
    .filter((calendar) => !calendar.primary && calendar.writable)
    .map((calendar) => ({ id: calendar.id, name: calendar.name }))
  const used = liveAreas(areas)
    .map((area) => area.calendarId)
    .filter((id) => id && id !== MAIN_CALENDAR && !others.some((calendar) => calendar.id === id))
    .map((id) => ({ id: id, name: calendars.find((calendar) => calendar.id === id)?.name ?? 'A calendar' }))
  return [main, ...others, ...used]
}

// The name of the calendar an Area sends to, for its box and the list.
export function calendarName(calendars, areas, area) {
  const id = calendarOf(areas, area)
  if (id === MAIN_CALENDAR) return 'Main calendar'
  return calendars.find((calendar) => calendar.id === id)?.name ?? 'A calendar'
}

// Every box and line. positions: { [nodeId]: { x, y } } from settings.
export function buildGraph(areas, calendars, positions = {}) {
  const live = liveAreas(areas)
  const nodes = []
  const edges = []
  const place = (id, fallback) => positions[id] ?? fallback

  let row = 0
  for (const top of topAreas(live)) {
    const subs = childrenOf(live, top.id)
    nodes.push({
      id: areaNodeId(top.id),
      type: 'area',
      position: place(areaNodeId(top.id), { x: COLUMN_X.top, y: row * ROW_GAP }),
      data: { area: top, hex: hexOf(areas, top), isSub: false, calendar: calendarName(calendars, areas, top) },
    })
    subs.forEach((sub, index) => {
      nodes.push({
        id: areaNodeId(sub.id),
        type: 'area',
        position: place(areaNodeId(sub.id), { x: COLUMN_X.sub, y: (row + index) * ROW_GAP }),
        data: { area: sub, hex: hexOf(areas, sub), isSub: true, calendar: calendarName(calendars, areas, sub) },
      })
      edges.push({ id: `parent:${sub.id}`, source: areaNodeId(top.id), target: areaNodeId(sub.id), data: { kind: 'parent', areaId: sub.id } })
    })
    row += Math.max(1, subs.length)
  }

  // The calendars sit level with the middle of the Areas.
  const linkable = linkableCalendars(calendars, areas)
  const top = Math.max(0, ((row - linkable.length) * ROW_GAP) / 2)
  linkable.forEach((calendar, index) => {
    nodes.push({
      id: calendarNodeId(calendar.id),
      type: 'calendar',
      position: place(calendarNodeId(calendar.id), { x: COLUMN_X.calendar, y: top + index * ROW_GAP }),
      data: { calendar: calendar },
    })
  })

  // A line only for a calendar an Area picked itself. One that uses its
  // parent's says so on its box instead.
  for (const area of live) {
    if (!area.calendarId) continue
    edges.push({
      id: `calendar:${area.id}`,
      source: areaNodeId(area.id),
      target: calendarNodeId(area.calendarId),
      animated: false,
      data: { kind: 'calendar', areaId: area.id },
    })
  }

  return { nodes: nodes, edges: edges }
}

// What drawing a line from one box to another changes:
// { id, changes } for the Area to update, or { error } in words.
export function connectionChange(areas, sourceNodeId, targetNodeId) {
  const source = readNodeId(sourceNodeId)
  const target = readNodeId(targetNodeId)

  if (source.kind === 'calendar' && target.kind === 'area') return connectionChange(areas, targetNodeId, sourceNodeId)
  if (source.kind !== 'area') return { error: 'Draw lines from an Area.' }

  if (target.kind === 'calendar') return { id: source.id, changes: { calendarId: target.id } }

  if (!canNest(areas, target.id, source.id)) {
    const parent = findArea(areas, source.id)
    if (parent?.parentId) return { error: 'Sub-areas can’t have sub-areas of their own.' }
    return { error: 'An Area with sub-areas can’t go under another one.' }
  }
  return { id: target.id, changes: { parentId: source.id, status: 'active' } }
}

// What deleting a line undoes.
export function removalChange(edge) {
  if (edge.data?.kind === 'calendar') return { id: edge.data.areaId, changes: { calendarId: null } }
  if (edge.data?.kind === 'parent') return { id: edge.data.areaId, changes: { parentId: null } }
  return null
}
