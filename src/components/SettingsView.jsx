/*
  SettingsView.jsx — Areas and settings, a screen of its own.

    Areas            the canvas (Areas, sub-areas and the calendars they
                     send to, wired up by dragging lines) or the same as a
                     list. On a phone, always the list.
    Planning         free hours per day, the active Area limit, rollover
    Google Calendar  which calendars' events show in Dagen (and count as
                     busy); on a phone, signing in too
    Time away        trips and holidays: days with no capacity
    Repeating tasks  every series, to edit or stop
    Your data        copy or import the whole planner, or start empty

  Adding and editing happens in the pop-up (AreaForm, AwayForm, TaskForm).
*/

import { Suspense, lazy, useState, useSyncExternalStore } from 'react'
import { PencilIcon, PlusIcon, XIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { NativeSelect } from '@/components/ui/native-select'
import { Switch } from '@/components/ui/switch'
import { STATUS_NAMES, areaPath, childrenOf, findArea, formatLastWorked, hexOf, lastDoneOn, topAreas } from '../lib/areas.js'
import { calendarName } from '../lib/areaGraph.js'
import { describeAway, sortedAway } from '../lib/away.js'
import { WEEKDAY_NAMES, formatDuration } from '../lib/dates.js'
import AccountBox from './AccountBox.jsx'
import CalendarPicker from './CalendarPicker.jsx'
import DataSection from './DataSection.jsx'
import ViewHead from './ViewHead.jsx'

// The canvas (and React Flow with it) loads only when it's first shown,
// so the rest of Dagen starts faster.
const AreasCanvas = lazy(() => import('./AreasCanvas.jsx'))

// Is the screen phone-sized? (No matchMedia, as in tests: treat as a
// phone, which shows the plain list.)
const NARROW = '(max-width: 760px)'
function subscribe(callback) {
  if (typeof window.matchMedia !== 'function') return () => {}
  const query = window.matchMedia(NARROW)
  query.addEventListener('change', callback)
  return () => query.removeEventListener('change', callback)
}
const isNarrow = () => typeof window.matchMedia !== 'function' || window.matchMedia(NARROW).matches

// Half-hour steps from 0 to 16 hours, for the free-hours lists.
const HOUR_OPTIONS = Array.from({ length: 33 }, (_, index) => index / 2)
const LIMIT_OPTIONS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]

function AreaList({ areas, tasks, calendars, onEdit, onAddSub, onRestore }) {
  const live = areas.filter((area) => !area.archived)
  const archived = areas.filter((area) => area.archived)
  const ordered = topAreas(live).flatMap((top) => [top, ...childrenOf(live, top.id)])

  const row = (area) => {
    const isSub = Boolean(area.parentId)
    return (
      <tr key={area.id} className={[area.archived && 'archived', isSub && 'sub'].filter(Boolean).join(' ') || undefined}>
        <td>
          <span className="dot" style={{ backgroundColor: hexOf(areas, area) }} />
          {area.archived ? areaPath(areas, area) : area.name}
        </td>
        <td>{calendarName(calendars, areas, area)}</td>
        <td className="meta">{area.prefix || (isSub && findArea(areas, area.parentId)?.prefix ? '(parent’s)' : '—')}</td>
        <td>{area.archived ? 'Archived' : isSub ? '' : STATUS_NAMES[area.status]}</td>
        <td className="num">{isSub ? '' : `${area.monthlyBudgetHours}h`}</td>
        <td className="meta">{formatLastWorked(lastDoneOn(area.id, tasks, areas))}</td>
        <td className="num">
          {area.archived ? (
            <Button size="sm" variant="outline" onClick={() => onRestore(area.id)} aria-label={`Restore ${area.name}`}>
              Restore
            </Button>
          ) : (
            <span className="row-buttons">
              {!isSub && (
                <Button variant="ghost" size="icon" onClick={() => onAddSub(area.id)} aria-label={`Add a sub-area to ${area.name}`}>
                  <PlusIcon />
                </Button>
              )}
              <Button variant="ghost" size="icon" onClick={() => onEdit(area.id)} aria-label={`Edit ${area.name}`}>
                <PencilIcon />
              </Button>
            </span>
          )}
        </td>
      </tr>
    )
  }

  return (
    // The table scrolls sideways on a narrow phone, not the page.
    <div className="scroll-x">
      <table className="table area-tree">
        <thead>
          <tr>
            <th>Area</th>
            <th>Calendar</th>
            <th>Prefix</th>
            <th>Status</th>
            <th className="num">Budget / month</th>
            <th>Last done</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {ordered.map(row)}
          {archived.map(row)}
        </tbody>
      </table>
    </div>
  )
}

function AreasCard({ areas, tasks, calendars, positions, onEdit, onAdd, onAddSub, onRestore, onChangeArea, onMove, onProblem }) {
  const narrow = useSyncExternalStore(subscribe, isNarrow)
  const [view, setView] = useState('canvas')
  const showCanvas = !narrow && view === 'canvas' && areas.some((area) => !area.archived)

  return (
    <Card className="gap-2 py-3" role="region" aria-label="Areas">
      <CardHeader className="card-head">
        <CardTitle>Areas</CardTitle>
        <span className="row-buttons">
          {!narrow && (
            <div className="segmented" role="group" aria-label="Show Areas as">
              {['canvas', 'list'].map((option) => (
                <Button key={option} size="sm" variant={option === view ? 'default' : 'ghost'} aria-pressed={option === view} onClick={() => setView(option)}>
                  {option === 'canvas' ? 'Canvas' : 'List'}
                </Button>
              ))}
            </div>
          )}
          <Button size="sm" variant="outline" onClick={onAdd}>
            + Area
          </Button>
        </span>
      </CardHeader>
      <CardContent>
        {areas.length === 0 ? (
          <p className="empty">
            No Areas yet. Add the things you&apos;re involved in: a course, a project, the job search. Then
            put sub-areas under them, and pick the Google calendar each one goes to.
          </p>
        ) : showCanvas ? (
          <Suspense fallback={<p className="empty">Loading the canvas…</p>}>
            <AreasCanvas
              areas={areas}
              calendars={calendars}
              positions={positions}
              onEdit={onEdit}
              onAddSub={onAddSub}
              onChangeArea={onChangeArea}
              onMove={onMove}
              onProblem={onProblem}
            />
            <p className="meta">
              Drag from an Area&apos;s right edge to a calendar to send its tasks there, or to another Area to
              put it underneath. Click a line and press Delete to undo it. A sub-area without its own line uses
              its parent&apos;s calendar.
            </p>
          </Suspense>
        ) : (
          <AreaList areas={areas} tasks={tasks} calendars={calendars} onEdit={onEdit} onAddSub={onAddSub} onRestore={onRestore} />
        )}
      </CardContent>
    </Card>
  )
}

function PlanningSettings({ settings, activeCount, onChange }) {
  const setCapacity = (kind, hours) => onChange({ ...settings, capacity: { ...settings.capacity, [kind]: hours } })

  return (
    <Card className="gap-2 py-3" role="region" aria-label="Planning">
      <CardHeader>
        <CardTitle>Planning</CardTitle>
      </CardHeader>
      <CardContent className="field-grid">
        <p className="meta wide">Free hours you can give your Areas each day, before fixed events are taken out.</p>
        <label className="field">
          Free hours, weekdays
          <NativeSelect value={settings.capacity.weekday} onChange={(event) => setCapacity('weekday', Number(event.target.value))}>
            {HOUR_OPTIONS.map((hours) => (
              <option key={hours} value={hours}>
                {hours}h
              </option>
            ))}
          </NativeSelect>
        </label>
        <label className="field">
          Free hours, weekends
          <NativeSelect value={settings.capacity.weekend} onChange={(event) => setCapacity('weekend', Number(event.target.value))}>
            {HOUR_OPTIONS.map((hours) => (
              <option key={hours} value={hours}>
                {hours}h
              </option>
            ))}
          </NativeSelect>
        </label>
        <label className="field">
          Active Area limit
          <NativeSelect
            value={settings.activeAreaLimit}
            onChange={(event) => onChange({ ...settings, activeAreaLimit: Number(event.target.value) })}
          >
            {LIMIT_OPTIONS.map((limit) => (
              <option key={limit} value={limit}>
                {limit}
              </option>
            ))}
          </NativeSelect>
        </label>
        {activeCount > settings.activeAreaLimit && (
          <p className="clash-note wide">
            ⚠ {activeCount} active Areas, more than your limit of {settings.activeAreaLimit}. Could one be on
            maintain?
          </p>
        )}
        {/* Not inside a <form>, so wrapping it in the label is enough. */}
        <label className="toggle wide">
          <Switch
            checked={settings.rolloverEnabled}
            onCheckedChange={(checked) => onChange({ ...settings, rolloverEnabled: checked })}
          />
          Offer to roll over unfinished tasks each morning
        </label>
      </CardContent>
    </Card>
  )
}

// Every repeating series: what, when, and its Area. Edit one in the
// pop-up, or stop it (its undone copies from today on go too).
function RepeatingList({ rules, areas, onEdit, onDelete }) {
  return (
    <Card className="gap-2 py-3" role="region" aria-label="Repeating tasks">
      <CardHeader>
        <CardTitle>Repeating tasks</CardTitle>
      </CardHeader>
      <CardContent>
        {rules.length === 0 ? (
          <p className="empty">Nothing repeats yet. In a task, set Repeats to every day or every week.</p>
        ) : (
          <ul className="item-list">
            {rules.map((rule) => {
              const area = findArea(areas, rule.areaId)
              return (
                <li key={rule.id} className="item">
                  <span className="dot" style={{ backgroundColor: hexOf(areas, area) }} />
                  <span className="item-text">
                    <span>{rule.title}</span>
                    <span className="meta">
                      {rule.repeat === 'daily' ? 'Every day' : `Every ${WEEKDAY_NAMES[rule.weekday]}`} at {rule.time} ·{' '}
                      {formatDuration(rule.durationMin)}
                      {rule.fixed && ' · fixed'}
                      {rule.until && ` · until ${rule.until}`}
                      {area && ` · ${areaPath(areas, area)}`}
                    </span>
                  </span>
                  <Button variant="ghost" size="icon" onClick={() => onEdit(rule)} aria-label={`Edit the ${rule.title} series`}>
                    <PencilIcon />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="text-destructive hover:text-destructive"
                    onClick={() => onDelete(rule.id)}
                    aria-label={`Stop the ${rule.title} series`}
                  >
                    <XIcon />
                  </Button>
                </li>
              )
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  )
}

function TimeAway({ away, onAdd, onEdit }) {
  return (
    <Card className="gap-2 py-3" role="region" aria-label="Time away">
      <CardHeader className="card-head">
        <CardTitle>Time away</CardTitle>
        <Button size="sm" variant="outline" onClick={onAdd}>
          + Time away
        </Button>
      </CardHeader>
      <CardContent>
        {away.length === 0 ? (
          <p className="empty">No trips or holidays. Days away have no free hours.</p>
        ) : (
          <ul className="item-list">
            {sortedAway(away).map((block) => (
              <li key={block.id} className="item">
                <span className="item-text">
                  <span>{block.title}</span>
                  <span className="meta">{describeAway(block)}</span>
                </span>
                <Button variant="ghost" size="icon" onClick={() => onEdit(block.id)} aria-label={`Edit ${block.title}`}>
                  <PencilIcon />
                </Button>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  )
}

function SettingsView({
  areas,
  tasks,
  templates,
  away,
  settings,
  activeCount,
  account,
  calendar,
  onEditArea,
  onAddArea,
  onAddSubArea,
  onRestoreArea,
  onChangeArea,
  onMoveNode,
  onProblem,
  onChangeSettings,
  onEditRule,
  onDeleteRule,
  onAddAway,
  onEditAway,
  getExport,
  onImport,
  onClear,
}) {
  return (
    <section className="view" aria-label="Areas and settings">
      <ViewHead
        title="Areas and settings"
        sub={`${areas.filter((area) => !area.archived).length} Areas · ${tasks.length} tasks · ${templates.length} repeating`}
      />

      <AreasCard
        areas={areas}
        tasks={tasks}
        calendars={calendar.calendars}
        positions={settings.canvas}
        onEdit={onEditArea}
        onAdd={onAddArea}
        onAddSub={onAddSubArea}
        onRestore={onRestoreArea}
        onChangeArea={onChangeArea}
        onMove={onMoveNode}
        onProblem={onProblem}
      />

      <div className="cards-grid">
        <PlanningSettings settings={settings} activeCount={activeCount} onChange={onChangeSettings} />

        <Card className="gap-2 py-3" role="region" aria-label="Google Calendar">
          <CardHeader>
            <CardTitle>Google Calendar</CardTitle>
          </CardHeader>
          <CardContent>
            {/* The rail's bottom is hidden on a phone: sign in here instead. */}
            <div className="phone-only">
              <AccountBox {...account} />
            </div>
            {calendar.connected ? (
              <>
                <p className="meta">Events in the ticked calendars show in Dagen, count as busy, and can be edited here.</p>
                <CalendarPicker calendars={calendar.calendars} chosen={calendar.chosen} onToggle={calendar.onToggle} />
              </>
            ) : (
              <p className="empty desktop-only">Sign in with Google at the bottom of the menu to show your calendars here.</p>
            )}
          </CardContent>
        </Card>

        <TimeAway away={away} onAdd={onAddAway} onEdit={onEditAway} />

        <RepeatingList rules={templates} areas={areas} onEdit={onEditRule} onDelete={onDeleteRule} />

        <Card className="gap-2 py-3" role="region" aria-label="Your data">
          <CardHeader>
            <CardTitle>Your data</CardTitle>
          </CardHeader>
          <CardContent>
            <DataSection getExport={getExport} onImport={onImport} onClear={onClear} />
          </CardContent>
        </Card>
      </div>
    </section>
  )
}

export default SettingsView
