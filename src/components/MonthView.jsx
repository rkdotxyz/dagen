/*
  MonthView.jsx — a month at a glance, and whether your budgets fit it.

  At the top, the finding: "December has 84h free" or "3 overpacked days
  in December", with planned hours, deadlines and work done below, and
  ‹ Today › to move a month at a time.

  Then a calendar, Monday first, with only the month's own days. Each day
  shows its date and short labels: deadlines ("Due: …"), one-off fixed
  events and priorities. Time away is tinted, overpacked days get an
  amber edge, today is outlined, and tapping a day opens it on the Day
  screen. Weekly repeating things are left out of the labels so the cells
  stay readable; they still count in the hours.

  Beside it (below on a phone), the monthly hour budgets: one row per
  Area that isn't paused, − and + to move it an hour at a time, and a bar
  of all budgets against the hours the month really has.

  Below both, the quarter the month is in (QuarterAreas.jsx): which Areas
  are active, maintained or paused, and each active Area's goal.
*/

import { MinusIcon, PlusIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { daySummary, monthSummary } from '../lib/capacity.js'
import { areaColor } from '../lib/colors.js'
import { dayNumber, formatHours, formatShortDay, monthDays } from '../lib/dates.js'
import {
  budgetAreas,
  budgetCheck,
  cellLabels,
  deadlinesIn,
  monthGrid,
  monthHeadline,
  monthName,
  monthSubline,
  nudgedBudget,
  trackedHoursIn,
} from '../lib/month.js'
import QuarterAreas from './QuarterAreas.jsx'
import ViewHead, { NavButtons } from './ViewHead.jsx'

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

function DayCell({ day, isToday, summary, labels, more, onOpen }) {
  const over = summary.free < -0.01

  // What a screen reader hears: the day, then anything worth knowing.
  const spoken = [
    formatShortDay(day),
    summary.away && `away, ${summary.away.title}`,
    over && `over by ${formatHours(-summary.free)}`,
    ...labels.map((label) => label.text),
    more > 0 && `${more} more`,
  ]
    .filter(Boolean)
    .join(', ')

  return (
    <button
      type="button"
      className={['cal-cell', isToday && 'today', over && 'over', summary.away && 'away'].filter(Boolean).join(' ')}
      onClick={() => onOpen(day)}
      aria-label={spoken}
    >
      <span className="cal-date">{dayNumber(day)}</span>
      {/* The trip's name on its first day, or on the 1st of the month. */}
      {summary.away && (summary.away.startDay === day || day.endsWith('-01')) && (
        <span className="cal-label cal-away">{summary.away.title}</span>
      )}
      {labels.map((label) => (
        // "cal-fixed", not "fixed": Tailwind's "fixed" class means
        // position: fixed, and would pull the label out of the cell.
        <span key={label.id} className={`cal-label cal-${label.kind}`}>
          {label.text}
        </span>
      ))}
      {more > 0 && <span className="cal-more">+{more} more</span>}
    </button>
  )
}

function Budgets({ areas, summary, onChangeBudget }) {
  const rows = budgetAreas(areas)
  const check = budgetCheck(areas, summary)
  const fill = check.room > 0 ? Math.min(check.total / check.room, 1) : check.total > 0 ? 1 : 0

  return (
    <Card className="side-card gap-2 py-3" role="region" aria-label="Monthly budgets">
      <CardHeader>
        <CardTitle>Monthly hour budgets</CardTitle>
      </CardHeader>
      <CardContent>
        {rows.length === 0 ? (
          <p className="empty">No budgets yet. Add Areas and give them hours here.</p>
        ) : (
          <>
            <div className={check.over ? 'cap over' : 'cap'} aria-hidden="true">
              <b style={{ width: `${fill * 100}%` }} />
            </div>
            <p className={check.over ? 'meta clash-note' : 'meta'}>{check.message}</p>
            <p className="meta">
              {check.total}h budgeted of {check.room}h after fixed time
            </p>
            <ul className="budget-list">
              {rows.map((area) => (
                <li key={area.id} className="budget-row">
                  <span className="dot" style={{ backgroundColor: areaColor(area, areas) }} />
                  <span className="budget-name">{area.name}</span>
                  <Button
                    variant="outline"
                    size="icon"
                    className="size-8"
                    onClick={() => onChangeBudget(area.id, nudgedBudget(area, -1))}
                    disabled={(area.monthlyBudgetHours ?? 0) <= 0}
                    aria-label={`Less time for ${area.name}`}
                  >
                    <MinusIcon />
                  </Button>
                  <span className="budget-hours">{area.monthlyBudgetHours ?? 0}h</span>
                  <Button
                    variant="outline"
                    size="icon"
                    className="size-8"
                    onClick={() => onChangeBudget(area.id, nudgedBudget(area, 1))}
                    aria-label={`More time for ${area.name}`}
                  >
                    <PlusIcon />
                  </Button>
                </li>
              ))}
            </ul>
          </>
        )}
      </CardContent>
    </Card>
  )
}

function MonthView({
  monthDay,
  today,
  tasks,
  busy,
  areas,
  entries,
  settings,
  away,
  onShiftMonth,
  onThisMonth,
  onOpenDay,
  onChangeBudget,
  onChangeArea,
  onEditArea,
}) {
  const context = { tasks: tasks, busy: busy, settings: settings, away: away }
  const summary = monthSummary(monthDays(monthDay), context)
  const month = monthDay.slice(0, 7)

  return (
    <section className="view" aria-label="Month">
      <ViewHead
        title={monthHeadline(summary, monthDay)}
        sub={`${monthName(monthDay, true)} · ${monthSubline(summary, deadlinesIn(monthDay, tasks), trackedHoursIn(monthDay, entries))}`}
      >
        <NavButtons unit="month" todayName="Go to this month" onShift={onShiftMonth} onToday={onThisMonth} />
      </ViewHead>

      <div className="grid2">
        <div className="main-col">
          <div className="cal" role="group" aria-label={monthName(monthDay, true)}>
            {WEEKDAYS.map((name) => (
              <span key={name} className="cal-head" aria-hidden="true">
                {name}
              </span>
            ))}
            {monthGrid(monthDay)
              .flat()
              .map((day) => {
                // Days of the months either side stay as empty spaces.
                if (day.slice(0, 7) !== month) return <span key={day} className="cal-blank" aria-hidden="true" />
                const { labels, more } = cellLabels(day, tasks, busy)
                return (
                  <DayCell
                    key={day}
                    day={day}
                    isToday={day === today}
                    summary={daySummary(day, context)}
                    labels={labels}
                    more={more}
                    onOpen={onOpenDay}
                  />
                )
              })}
          </div>
          <p className="meta">
            Outlined: deadlines · With a lock band: one-off fixed events · Tinted: time away.
            Weekly events are left out of the days to keep them readable; they still count in the
            hours. Click a day to open it.
          </p>
        </div>

        <aside className="side-col">
          <Budgets areas={areas} summary={summary} onChangeBudget={onChangeBudget} />
        </aside>
      </div>

      <QuarterAreas
        monthDay={monthDay}
        areas={areas}
        entries={entries}
        settings={settings}
        onChangeArea={onChangeArea}
        onEditArea={onEditArea}
      />
    </section>
  )
}

export default MonthView
