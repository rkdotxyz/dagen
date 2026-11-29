/*
  InsightsView.jsx — where the time actually went.

  A Week / Month / Quarter switch (a calendar quarter), then the finding
  as the headline ("November went to Study and Making; Career got 7%"),
  then:

    tiles      most behind plan · untouched longest · estimates vs
               reality · paused but still used: the number first, then
               what it's about
    by life    tracked time split by the four life areas: one bar, and a
               legend with hours and percentages (the legend is the table:
               every slice is named in words, never by colour alone)
    by Area    planned budget as an outline, tracked time as a fill
    switching  how many Areas got time on each of the last 14 days
    top 5      the labels that took the most hours

  Every number comes from insights.js. With no data a tile shows "—" and
  a hint, never NaN.
*/

import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { LIFE_AREAS } from '../config.js'
import { areaColor } from '../lib/colors.js'
import { formatHours, formatShortDay, weekdayLetter } from '../lib/dates.js'
import {
  BUSY_SWITCHING,
  areasPerDay,
  balanceScore,
  budgetVsActual,
  categoryShares,
  entriesIn,
  estimateAccuracy,
  insightsHeadline,
  longestUntouched,
  mostBehind,
  pausedButUsed,
  periodRange,
  plannedByLife,
  topLabels,
  trackedByArea,
  trackedByLife,
} from '../lib/insights.js'
import ViewHead from './ViewHead.jsx'

const PERIODS = [
  { id: 'week', name: 'Week' },
  { id: 'month', name: 'Month' },
  { id: 'quarter', name: 'Quarter' },
]

const percent = (share) => `${Math.round(share * 100)}%`

// One stat tile: what it measures, the number, and what it's about (or a
// hint when there's nothing to show yet).
function Tile({ label, value, detail }) {
  return (
    <Card className="stat-tile gap-1 px-4 py-3" role="group" aria-label={label}>
      <span className="meta">{label}</span>
      <span className="stat-value">{value ?? '—'}</span>
      <span className="meta">{detail}</span>
    </Card>
  )
}

function InsightsView({ period, today, tasks, areas, entries, activeTimer, onChangePeriod }) {
  const range = periodRange(period, today)
  const now = new Date()
  const inRange = entriesIn(range, entries, activeTimer, now)
  // For "untouched longest" and the 14 days, every entry counts.
  const allEntries = entriesIn({ from: '0000-01-01', to: '9999-12-31' }, entries, activeTimer, now)

  const tracked = trackedByLife(inRange, areas)
  const planned = plannedByLife(range, tasks, today, areas)
  const shares = categoryShares(tracked, LIFE_AREAS)
  const total = Object.values(tracked).reduce((sum, hours) => sum + hours, 0)
  const balance = balanceScore(planned, tracked, LIFE_AREAS)

  const rows = budgetVsActual(areas, inRange, range)
  const behind = mostBehind(rows)
  const untouched = longestUntouched(areas, allEntries, today)
  const accuracy = estimateAccuracy(tasks, entries, range)
  const paused = pausedButUsed(areas, inRange)
  const byArea = trackedByArea(inRange)
  const pausedHours = paused.reduce((sum, area) => sum + (byArea[area.id] ?? 0), 0)

  let accuracyDetail = 'Tick off tasks you tracked time on'
  if (accuracy !== null) {
    const off = Math.round(Math.abs(accuracy - 1) * 100)
    accuracyDetail =
      off < 5 ? 'Your estimates are about right' : `Done tasks took ${off}% ${accuracy > 1 ? 'longer' : 'less time'} than planned`
  }

  const shown = rows.filter((row) => row.budget > 0 || row.actual > 0)
  const scale = Math.max(1, ...shown.map((row) => Math.max(row.budget, row.actual)))
  const days = areasPerDay(allEntries, today, 14)
  const top = topLabels(inRange, 5)

  return (
    <section className="view" aria-label="Insights">
      <ViewHead
        title={insightsHeadline(range, tracked, planned, LIFE_AREAS)}
        sub={`${formatHours(total)} tracked between ${formatShortDay(range.from)} and ${formatShortDay(range.to)}`}
      >
        <div className="segmented" role="group" aria-label="Period">
          {PERIODS.map((item) => (
            <Button
              key={item.id}
              size="sm"
              variant={item.id === period ? 'default' : 'ghost'}
              aria-pressed={item.id === period}
              onClick={() => onChangePeriod(item.id)}
            >
              {item.name}
            </Button>
          ))}
        </div>
      </ViewHead>

      <div className="stat-tiles">
        <Tile
          label="Most behind plan"
          value={behind ? percent(behind.ratio) : null}
          detail={
            behind
              ? `${behind.area.name} · ${formatHours(behind.actual)} of ${formatHours(behind.budget)}`
              : areas.some((area) => !area.archived)
                ? 'Give active Areas a monthly budget'
                : 'Add Areas to see this'
          }
        />
        <Tile
          label="Untouched longest"
          value={untouched ? (untouched.last === null ? 'Never' : `${untouched.days} days`) : null}
          detail={untouched ? untouched.area.name : 'Add Areas to see this'}
        />
        <Tile
          label="Estimates vs reality"
          value={accuracy !== null ? `${(Math.round(accuracy * 10) / 10).toFixed(1)}×` : null}
          detail={accuracyDetail}
        />
        <Tile
          label="Paused but still used"
          value={formatHours(pausedHours)}
          detail={paused.length > 0 ? paused.map((area) => area.name).join(', ') : 'None'}
        />
      </div>

      <Card className="gap-2 py-3" role="region" aria-label="By life area">
        <CardHeader className="card-head">
          <CardTitle>By life area</CardTitle>
          {balance !== null && <span className="meta">Balance with plan: {balance}/100</span>}
        </CardHeader>
        <CardContent>
          {shares.length === 0 ? (
            <p className="empty">— Nothing tracked in this period. Start a timer or log time.</p>
          ) : (
            <>
              {/* Decoration: the legend below says the same in words. */}
              <div className="split-bar" aria-hidden="true">
                {shares.map((item) => (
                  <span
                    key={item.category.id}
                    className="split-segment"
                    style={{ flexGrow: item.share, backgroundColor: item.category.hex }}
                    title={`${item.category.name}: ${formatHours(item.hours)} · ${percent(item.share)}`}
                  />
                ))}
              </div>
              <ul className="legend-row">
                {shares.map((item) => (
                  <li key={item.category.id}>
                    <span className="dot" style={{ backgroundColor: item.category.hex }} />
                    <span>{item.category.name}</span>
                    <span className="meta">
                      {formatHours(item.hours)} · {percent(item.share)}
                    </span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </CardContent>
      </Card>

      <div className="grid2 insights-lower">
        <Card className="gap-2 py-3" role="region" aria-label="Planned vs actual">
          <CardHeader>
            <CardTitle>Planned vs actual</CardTitle>
          </CardHeader>
          <CardContent>
            {shown.length === 0 ? (
              <p className="empty">— Give Areas a monthly budget, or track time on them.</p>
            ) : (
              <ul className="area-bars">
                {shown.map((row) => {
                  const low = row.budget > 0 && row.actual / row.budget < 0.5
                  const text = `${formatHours(row.actual)} / ${formatHours(row.budget)}`
                  return (
                    <li key={row.area.id} className="area-bar-row">
                      <span className="area-bar-name">{row.area.name}</span>
                      <span className="area-bar-track" title={`${row.area.name}: ${text}`} aria-hidden="true">
                        <span className="area-bar-plan" style={{ width: `${(row.budget / scale) * 100}%` }} />
                        <span
                          className="area-bar-fill"
                          style={{ width: `${(row.actual / scale) * 100}%`, backgroundColor: areaColor(row.area) }}
                        />
                      </span>
                      <span className={low ? 'num clash-note' : 'num meta'}>{text}</span>
                    </li>
                  )
                })}
              </ul>
            )}
            <p className="meta">Outline: planned for this period · Fill: tracked</p>
          </CardContent>
        </Card>

        <div className="side-col">
          <Card className="gap-2 py-3" role="region" aria-label="Areas touched per day">
            <CardHeader>
              <CardTitle>Areas touched per day</CardTitle>
            </CardHeader>
            <CardContent>
              <ol className="spark">
                {days.map((item) => (
                  <li
                    key={item.day}
                    className={item.count >= BUSY_SWITCHING ? 'spark-day busy' : 'spark-day'}
                    title={`${formatShortDay(item.day)}: ${item.count} ${item.count === 1 ? 'Area' : 'Areas'}`}
                    aria-label={`${formatShortDay(item.day)}: ${item.count} ${item.count === 1 ? 'Area' : 'Areas'}`}
                  >
                    <span className="spark-bar" style={{ height: `${Math.min(item.count / 8, 1) * 100}%` }} />
                    <span className="spark-letter" aria-hidden="true">
                      {weekdayLetter(item.day)}
                    </span>
                  </li>
                ))}
              </ol>
              <p className="meta">Last 14 days. Amber: {BUSY_SWITCHING} or more Areas in a day, lots of switching.</p>
            </CardContent>
          </Card>

          <Card className="gap-2 py-3" role="region" aria-label="Where the hours went">
            <CardHeader>
              <CardTitle>Where the hours went</CardTitle>
            </CardHeader>
            <CardContent>
              {top.length === 0 ? (
                <p className="empty">— Nothing tracked in this period yet.</p>
              ) : (
                <ol className="top-labels">
                  {top.map((item) => (
                    <li key={item.label}>
                      <span>{item.label}</span>
                      <span className="meta num">{formatHours(item.hours)}</span>
                    </li>
                  ))}
                </ol>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </section>
  )
}

export default InsightsView
