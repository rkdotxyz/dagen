/*
  DayView.jsx — one day, in time order.

  At the top, the finding ("Saturday · 1h free" or "Friday is overpacked
  by 0.5h") with the date and the day's numbers under it, and ‹ Today ›.
  Then the week strip (tap a day, swipe for another week) and the bar of
  fixed, planned and free hours.

  The schedule lists everything on the day: big times on the left, then
  what it is (a tick for tasks, a lock for fixed events) with its Area
  and length, and on the right Start, "running", or Log as planned for a
  block that's over with nothing logged. "Any time" tasks come last.
  Under it: + Event, + Task, and "Pull in a task" from To place.

  Beside it (below on a phone), the day's time log.
*/

import { LockIcon, PencilIcon, PlusIcon } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { NativeSelect } from '@/components/ui/native-select'
import { findArea } from '../lib/areas.js'
import { isFixedItem } from '../lib/capacity.js'
import { itemColor } from '../lib/colors.js'
import { formatDuration, formatHours, formatMonthLabel, weekDays } from '../lib/dates.js'
import { dayHeadline } from '../lib/planning.js'
import { entryMinutes } from '../lib/timer.js'
import CapacityBar from './CapacityBar.jsx'
import { TaskPills, TitleIcons } from './TaskMarks.jsx'
import ViewHead, { NavButtons } from './ViewHead.jsx'
import WeekStrip from './WeekStrip.jsx'

const SOURCE_NAMES = { timer: 'timer', manual: 'by hand', 'as-planned': 'as planned' }

// "Saturday 28 November"
function longDate(day) {
  return new Date(`${day}T12:00`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })
}

function ScheduleRow({ item, area, color, conflicts, today, timer, isRule, onEdit, onToggle }) {
  const isBusy = Boolean(item.external)
  const isDone = item.status === 'done'
  const fixed = isFixedItem(item)
  const running = timer.runningTaskId === item.id

  const meta = [
    area?.name,
    formatDuration(item.durationMin),
    fixed && 'fixed',
    isRule && 'weekly',
    isBusy && 'from your calendar',
  ].filter(Boolean)

  return (
    <li className={['sched-row', isDone && 'done', conflicts.length > 0 && 'clash'].filter(Boolean).join(' ')}>
      <span className="sched-time">{item.start ? item.start.slice(11, 16) : '—'}</span>

      <div className="sched-what">
        {fixed ? (
          <LockIcon className="sched-mark" aria-label="Fixed" role="img" />
        ) : (
          <Checkbox checked={isDone} onCheckedChange={() => onToggle(item.id)} aria-label={`Done: ${item.title}`} />
        )}
        <div className="item-text">
          {isBusy ? (
            <span>{item.title}</span>
          ) : (
            <button type="button" className="link-button sched-title" onClick={() => onEdit(item)} aria-label={`Edit ${item.title}`}>
              {item.tentative && <span className="tilde">~</span>}
              <TitleIcons task={{ ...item, fixed: false }} />
              {item.title}
            </button>
          )}
          <span className="meta">
            <span className="dot" style={{ backgroundColor: color }} />
            {meta.join(' · ')}
          </span>
          {conflicts.length > 0 && (
            <span className="clash-note">⚠ Overlaps {conflicts.map((other) => other.title).join(', ')}</span>
          )}
          <TaskPills task={item} today={today} />
        </div>
      </div>

      <div className="sched-actions">
        {!isBusy &&
          (running ? (
            <Badge className="running-badge">running</Badge>
          ) : (
            !isDone && (
              <Button size="sm" variant="outline" onClick={() => timer.onStart(item)} aria-label={`Start ${item.title}`}>
                Start
              </Button>
            )
          ))}
        {!isBusy && !running && timer.canLogAsPlanned(item) && (
          <Button size="sm" variant="outline" onClick={() => timer.onLogAsPlanned(item)}>
            Log as planned
          </Button>
        )}
      </div>
    </li>
  )
}

function TimeLogCard({ entries, areas, onAdd, onEdit }) {
  const total = entries.reduce((sum, entry) => sum + entryMinutes(entry), 0)

  return (
    <Card className="side-card gap-2 py-3" role="region" aria-label="Time log">
      <CardHeader className="card-head">
        <CardTitle>
          Time log <Badge variant="secondary">{total > 0 ? formatDuration(total) : '0m'}</Badge>
        </CardTitle>
        <Button size="sm" variant="outline" onClick={onAdd}>
          <PlusIcon />
          Log time
        </Button>
      </CardHeader>
      <CardContent>
        {entries.length === 0 ? (
          <p className="empty">No time logged yet. Start a block, or log time you forgot to track.</p>
        ) : (
          <ul className="item-list">
            {entries.map((entry) => {
              const area = findArea(areas, entry.areaId)
              return (
                <li key={entry.id} className="item">
                  <span className="dot" style={{ backgroundColor: itemColor(entry, areas) }} />
                  <span className="item-text">
                    <span>{entry.label}</span>
                    <span className="meta">
                      {entry.start.slice(11, 16)}–{entry.end.slice(11, 16)} · {formatDuration(entryMinutes(entry))}
                      {area && ` · ${area.name}`} · {SOURCE_NAMES[entry.source] ?? entry.source}
                    </span>
                  </span>
                  <Button variant="ghost" size="icon" onClick={() => onEdit(entry.id)} aria-label={`Edit time: ${entry.label}`}>
                    <PencilIcon />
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

function DayView({
  day,
  today,
  items,
  areas,
  templates,
  conflicts,
  summary,
  markers,
  entries,
  trackedHours,
  toPlace,
  timer,
  onSelectDay,
  onShiftDay,
  onToday,
  onShiftWeek,
  onEdit,
  onEditAway,
  onToggle,
  onNew,
  onPullIn,
  onEditEntry,
}) {
  const days = weekDays(day)
  const planned = items.filter((item) => !item.external).reduce((sum, item) => sum + item.durationMin, 0) / 60
  const isRule = (item) => Boolean(item.templateId && templates.some((rule) => rule.id === item.templateId && rule.fixed))

  return (
    <section className="view" aria-label="Day">
      <ViewHead
        title={dayHeadline(summary)}
        sub={`${longDate(day)} · ${items.length} ${items.length === 1 ? 'block' : 'blocks'} · ${formatHours(planned)} planned · ${formatHours(trackedHours)} tracked`}
      >
        <NavButtons unit="day" todayName="Go to today" onShift={onShiftDay} onToday={onToday} />
      </ViewHead>

      <WeekStrip
        days={days}
        selectedDay={day}
        today={today}
        markers={markers}
        monthLabel={formatMonthLabel(days)}
        onSelect={onSelectDay}
        onShiftWeek={onShiftWeek}
      />

      <CapacityBar summary={summary} />

      <div className="grid2">
        <div className="main-col">
          {summary.away && (
            <button type="button" className="away-banner wide" onClick={() => onEditAway(summary.away)}>
              {summary.away.title}: time away, no capacity
            </button>
          )}

          {items.length === 0 ? (
            <p className="empty">Nothing planned for this day.</p>
          ) : (
            <ul className="sched" aria-label="Schedule">
              {items.map((item) => (
                <ScheduleRow
                  key={item.id}
                  item={item}
                  area={findArea(areas, item.areaId)}
                  color={item.external ? 'var(--muted-foreground)' : itemColor(item, areas)}
                  conflicts={conflicts[item.id] ?? []}
                  today={today}
                  timer={timer}
                  isRule={isRule(item)}
                  onEdit={onEdit}
                  onToggle={onToggle}
                />
              ))}
            </ul>
          )}

          <div className="item-actions day-actions">
            <Button variant="outline" onClick={() => onNew('event', day)}>
              + Event
            </Button>
            <Button variant="outline" onClick={() => onNew('task', day)}>
              + Task
            </Button>
            {toPlace.length > 0 && (
              <NativeSelect
                className="pull-in w-auto min-w-48"
                value=""
                onChange={(event) => event.target.value && onPullIn(event.target.value, day)}
                aria-label="Pull a task into this day"
              >
                <option value="">Pull in a task…</option>
                {toPlace.map((task) => (
                  <option key={task.id} value={task.id}>
                    {task.title} · {formatDuration(task.durationMin)}
                  </option>
                ))}
              </NativeSelect>
            )}
          </div>
        </div>

        <aside className="side-col">
          <TimeLogCard entries={entries} areas={areas} onAdd={() => onNew('log', day)} onEdit={onEditEntry} />
        </aside>
      </div>
    </section>
  )
}

export default DayView
