/*
  DayView.jsx — one day, in time order.

  At the top, the finding ("Saturday · 1h free" or "Friday is overpacked
  by 0.5h") with the date and the day's numbers under it, and ‹ Today ›.
  Then the week strip (tap a day, swipe for another week) and the bar of
  fixed, planned and free hours.

  The schedule lists everything on the day: big times on the left, then
  what it is (a tick for tasks, a lock for fixed ones) with its Area and
  length. Events from your Google calendars are here too, in their
  Area's colour, and open in the same pop-up as anything else. "Any
  time" tasks come last. Under it: + Task, and "Pull in a task" from To
  place.
*/

import { LockIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { NativeSelect } from '@/components/ui/native-select'
import { areaPath, findArea } from '../lib/areas.js'
import { isFixedItem } from '../lib/capacity.js'
import { itemColor } from '../lib/colors.js'
import { formatDuration, formatHours, formatMonthLabel, weekDays } from '../lib/dates.js'
import { dayHeadline } from '../lib/planning.js'
import CapacityBar from './CapacityBar.jsx'
import { TaskPills, TitleIcons } from './TaskMarks.jsx'
import ViewHead, { NavButtons } from './ViewHead.jsx'
import WeekStrip from './WeekStrip.jsx'

// "Saturday 28 November"
function longDate(day) {
  return new Date(`${day}T12:00`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })
}

function ScheduleRow({ item, areaName, color, conflicts, today, repeat, onEdit, onToggle }) {
  const isBusy = Boolean(item.external)
  const isDone = item.status === 'done'
  const fixed = isFixedItem(item)

  const meta = [
    areaName,
    formatDuration(item.durationMin),
    fixed && 'fixed',
    repeat,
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
          <button type="button" className="link-button sched-title" onClick={() => onEdit(item)} aria-label={`Edit ${item.title}`}>
            {item.tentative && <span className="tilde">~</span>}
            <TitleIcons task={{ ...item, fixed: false }} />
            {item.title}
          </button>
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

    </li>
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
  toPlace,
  onSelectDay,
  onShiftDay,
  onToday,
  onShiftWeek,
  onEdit,
  onEditAway,
  onToggle,
  onNew,
  onPullIn,
}) {
  const days = weekDays(day)
  const planned = items.filter((item) => !item.external).reduce((sum, item) => sum + item.durationMin, 0) / 60
  // "weekly" or "daily" beside a copy made by a repeating rule.
  const repeatOf = (item) => templates.find((rule) => rule.id === item.templateId)?.repeat ?? null

  return (
    <section className="view" aria-label="Day">
      <ViewHead
        title={dayHeadline(summary)}
        sub={`${longDate(day)} · ${items.length} ${items.length === 1 ? 'block' : 'blocks'} · ${formatHours(planned)} planned`}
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

      <div className="day-main">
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
                  areaName={findArea(areas, item.areaId) ? areaPath(areas, findArea(areas, item.areaId)) : null}
                  color={itemColor(item, areas)}
                  conflicts={conflicts[item.id] ?? []}
                  today={today}
                  repeat={repeatOf(item)}
                  onEdit={onEdit}
                  onToggle={onToggle}
                />
              ))}
            </ul>
          )}

          <div className="item-actions day-actions">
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
    </section>
  )
}

export default DayView
