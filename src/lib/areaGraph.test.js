import { describe, expect, test } from 'vitest'
import { buildGraph, connectionChange, linkableCalendars, removalChange } from './areaGraph.js'

const area = (id, changes = {}) => ({ id: id, name: id, parentId: null, colorId: '7', calendarId: null, prefix: '', archived: false, ...changes })
const areas = [area('kth', { calendarId: 'kth-cal' }), area('dm', { parentId: 'kth', colorId: null }), area('home'), area('old', { archived: true })]
const calendars = [
  { id: 'me@example.com', name: 'Me', primary: true, writable: true },
  { id: 'kth-cal', name: 'KTH', primary: false, writable: true },
  { id: 'holidays', name: 'Holidays', primary: false, writable: false },
]

describe('the canvas', () => {
  test('main calendar first, then the ones Dagen may write to', () => {
    expect(linkableCalendars(calendars, areas).map((calendar) => calendar.name)).toEqual(['Main calendar', 'KTH'])
    expect(linkableCalendars([], areas).map((calendar) => calendar.id)).toEqual(['primary', 'kth-cal'])
  })

  test('boxes for live Areas and calendars, lines for sub-areas and picked calendars', () => {
    const { nodes, edges } = buildGraph(areas, calendars)
    expect(nodes.map((node) => node.id)).toEqual(['area:kth', 'area:dm', 'area:home', 'cal:primary', 'cal:kth-cal'])
    expect(edges.map((edge) => `${edge.source} > ${edge.target}`)).toEqual(['area:kth > area:dm', 'area:kth > cal:kth-cal'])
    expect(nodes.find((node) => node.id === 'area:dm').data.calendar).toBe('KTH')
  })

  test('a dragged box keeps its place', () => {
    const { nodes } = buildGraph(areas, calendars, { 'area:home': { x: 40, y: 500 } })
    expect(nodes.find((node) => node.id === 'area:home').position).toEqual({ x: 40, y: 500 })
  })
})

describe('drawing and deleting lines', () => {
  test('Area to calendar picks that calendar, from either end', () => {
    expect(connectionChange(areas, 'area:home', 'cal:kth-cal')).toEqual({ id: 'home', changes: { calendarId: 'kth-cal' } })
    expect(connectionChange(areas, 'cal:primary', 'area:home')).toEqual({ id: 'home', changes: { calendarId: 'primary' } })
  })

  test('Area to Area makes a sub-area, two levels at most', () => {
    expect(connectionChange(areas, 'area:kth', 'area:home')).toEqual({ id: 'home', changes: { parentId: 'kth', status: 'active' } })
    expect(connectionChange(areas, 'area:dm', 'area:home').error).toMatch(/can’t have sub-areas/)
    expect(connectionChange(areas, 'area:home', 'area:kth').error).toMatch(/with sub-areas/)
  })

  test('deleting a line undoes it', () => {
    expect(removalChange({ data: { kind: 'calendar', areaId: 'kth' } })).toEqual({ id: 'kth', changes: { calendarId: null } })
    expect(removalChange({ data: { kind: 'parent', areaId: 'dm' } })).toEqual({ id: 'dm', changes: { parentId: null } })
  })
})
