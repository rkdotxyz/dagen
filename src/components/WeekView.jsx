/*
  WeekView.jsx — the main planning screen: one week, seven days.

  At the top, the finding: "Week 48 has 6h of slack" or "Thursday is
  overpacked", with the dates, fixed and planned hours, and clashes below,
  and ‹ Today › to move a week at a time.

  Then a bar of how full the week is, and the seven days as columns
  (scrolling sideways inside their own box on a phone). Each day says its
  free hours and lists its blocks in time order: fixed ones (fixed events,
  lectures from your busy calendars) carry a lock and a solid band, so
  they read differently without relying on colour. Click a block to edit
  it, ▶ to time it. Today's column is tinted.

  Beside the days (below them on a phone): this week's priorities, and
  To place. On a computer, tasks can be dragged between To place and the
  days.

  All the sums come from capacity.js and planning.js.
*/

import { useState } from 'react'
import { LockIcon, PlayIcon, StarIcon } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { isFixedItem, weekSummary } from '../lib/capacity.js'
import { itemColor } from '../lib/colors.js'
import { formatDuration, formatShortDay, weekDays, weekdayName } from '../lib/dates.js'
import { dayOf } from '../lib/placement.js'
import { clashCount, freeNote, itemsOn, weekHeadline, weekPriorities, weekSubline } from '../lib/planning.js'
import { TaskPills } from './TaskMarks.jsx'
import ToPlaceCard from './ToPlaceCard.jsx'
import ViewHead, { NavButtons } from './ViewHead.jsx'

// "13:00 · 2.5h", or "Any time · 1h".
function whenOf(item) {
  const time = item.start ? item.start.slice(11, 16) : 'Any time'
  return `${time} · ${formatDuration(item.durationMin)}`
}

// One block in a day's column.
function Block({ item, areas, conflicts, timer, onEdit, onDragStart }) {
  const isBusy = Boolean(item.external)
  const isDone = item.status === 'done'
  const running = timer.runningTaskId === item.id
  const classNames = [
    'blk',
    isFixedItem(item) && 'is-fixed',
    isDone && 'done',
    running && 'run',
    conflicts.length > 0 && 'clash',
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <div
      className={classNames}
      style={{ '--c': isBusy ? undefined : itemColor(item, areas) }}
      draggable={!isBusy || undefined}
      onDragStart={isBusy ? undefined : (event) => onDragStart(event, item)}
    >
      <div className="blk-top">
        <span>
          {isFixedItem(item) && <LockIcon className="title-icon" aria-label="Fixed" role="img" />}
          {whenOf(item)}
        </span>
        {!isBusy && !isDone && (
          <button
            type="button"
            className="play"
            onClick={() => (running ? timer.onStop() : timer.onStart(item))}
            aria-label={running ? `Stop ${item.title}` : `Start ${item.title}`}
          >
            {running ? '●' : <PlayIcon />}
          </button>
        )}
      </div>
      {isBusy ? (
        <span className="blk-name">
          {item.title}
          <span className="meta"> · from your calendar</span>
        </span>
      ) : (
        <button type="button" className="blk-name" onClick={() => onEdit(item)} aria-label={`Edit ${item.title}`}>
          {item.priority && <StarIcon className="title-icon" aria-label="Priority" role="img" />}
          {item.title}
          {conflicts.length > 0 && <span className="clash-note"> ⚠ clash</span>}
        </button>
      )}
    </div>
  )
}

function DayColumn({ day, today, summary, items, areas, conflicts, timer, onOpenDay, onEdit, onEditAway, onDragStart, onDropOnDay }) {
  const [isDragOver, setIsDragOver] = useState(false)
  const over = summary.free < -0.01

  return (
    <section
      className={['day-col', day === today && 'today', isDragOver && 'drag-over'].filter(Boolean).join(' ')}
      aria-label={formatShortDay(day)}
      onDragOver={(event) => {
        if (summary.away) return
        event.preventDefault()
        setIsDragOver(true)
      }}
      onDragLeave={() => setIsDragOver(false)}
      onDrop={(event) => {
        event.preventDefault()
        setIsDragOver(false)
        const id = event.dataTransfer.getData('text/plain')
        if (id) onDropOnDay(id, day)
      }}
    >
      <h2 className="day-col-head">
        <button type="button" onClick={() => onOpenDay(day)} aria-label={`Open ${formatShortDay(day)}`}>
          {weekdayName(day).slice(0, 3)} {Number(day.slice(8))}
        </button>
        <span className={over ? 'clash-note' : undefined}>{freeNote(summary)}</span>
      </h2>

      {summary.away && (
        <button type="button" className="away-banner" onClick={() => onEditAway(summary.away)}>
          Away · {summary.away.title}
        </button>
      )}

      {items.map((item) => (
        <Block
          key={item.id}
          item={item}
          areas={areas}
          conflicts={conflicts[item.id] ?? []}
          timer={timer}
          onEdit={onEdit}
          onDragStart={onDragStart}
        />
      ))}
      {items.length === 0 && !summary.away && <p className="empty small">Nothing yet</p>}
    </section>
  )
}

function Priorities({ tasks, today }) {
  return (
    <Card className="side-card gap-2 py-3" role="region" aria-label="Priorities this week">
      <CardHeader>
        <CardTitle>Priorities this week</CardTitle>
      </CardHeader>
      <CardContent>
        {tasks.length === 0 ? (
          <p className="empty">None yet. Tick “Priority” on a task to list it here.</p>
        ) : (
          <ol className="item-list">
            {tasks.map((task) => {
              const day = dayOf(task)
              return (
                <li key={task.id} className="item">
                  <StarIcon className="title-icon" aria-hidden="true" />
                  <span className="item-text">
                    <span>{task.title}</span>
                    <span className="meta">
                      {day ? formatShortDay(day) : `due ${formatShortDay(task.due)}`}
                      {task.fixed && ' · fixed'}
                    </span>
                    <TaskPills task={task} today={today} />
                  </span>
                </li>
              )
            })}
          </ol>
        )}
      </CardContent>
    </Card>
  )
}

function WeekView({
  weekDay,
  today,
  tasks,
  busy,
  areas,
  settings,
  away,
  conflicts,
  toPlace,
  timer,
  onShiftWeek,
  onThisWeek,
  onOpenDay,
  onEdit,
  onEditAway,
  onNewTask,
  onPlace,
  onHalve,
  onDrop,
  onDropOnDay,
  onUnplace,
}) {
  const days = weekDays(weekDay)
  const summary = weekSummary(days, { tasks: tasks, busy: busy, settings: settings, away: away })

  const inWeek = [...tasks, ...busy].filter((item) => days.includes(dayOf(item)))
  const clashes = clashCount(conflicts, inWeek.map((item) => item.id))

  // How full the week is: planned work against the hours fixed time leaves.
  const room = Math.max(summary.base - summary.fixed, 0)
  const fill = room > 0 ? Math.min(summary.planned / room, 1) : summary.planned > 0 ? 1 : 0
  const over = summary.planned > room

  // Dragging carries the task's id; whoever receives the drop looks it up.
  function handleDragStart(event, task) {
    event.dataTransfer.setData('text/plain', task.id)
    event.dataTransfer.effectAllowed = 'move'
  }

  return (
    <section className="view" aria-label="Week">
      <ViewHead title={weekHeadline(summary)} sub={weekSubline(summary, clashes)}>
        <NavButtons unit="week" todayName="Go to this week" onShift={onShiftWeek} onToday={onThisWeek} />
      </ViewHead>

      <div className="grid2">
        <div className="main-col">
          <div className={over ? 'cap over' : 'cap'} aria-hidden="true">
            <b style={{ width: `${fill * 100}%` }} />
          </div>
          <p className="meta">
            Fixed events (with a lock) take capacity first. Tasks fill what&apos;s left. Click a
            block to edit it, ▶ to time it.
          </p>

          {/* Wide content scrolls sideways inside its own box, never the page. */}
          <div className="scroll-x">
            <div className="week-cols">
              {days.map((day, index) => (
                <DayColumn
                  key={day}
                  day={day}
                  today={today}
                  summary={summary.days[index]}
                  items={itemsOn(day, tasks, busy)}
                  areas={areas}
                  conflicts={conflicts}
                  timer={timer}
                  onOpenDay={onOpenDay}
                  onEdit={onEdit}
                  onEditAway={onEditAway}
                  onDragStart={handleDragStart}
                  onDropOnDay={onDropOnDay}
                />
              ))}
            </div>
          </div>
        </div>

        <aside className="side-col">
          <Priorities tasks={weekPriorities(tasks, days, today)} today={today} />
          <ToPlaceCard
            tasks={toPlace}
            areas={areas}
            today={today}
            onEdit={onEdit}
            onNew={onNewTask}
            onPlace={onPlace}
            onHalve={onHalve}
            onDrop={onDrop}
            onDragStart={handleDragStart}
            onDropHere={onUnplace}
          />
        </aside>
      </div>
    </section>
  )
}

export default WeekView
