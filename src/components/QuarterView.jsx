/*
  QuarterView.jsx — a calendar quarter, and where your attention goes.

  The headline counts active Areas, and says so when there are more than
  your limit ("6 active Areas this quarter, more than 5"). ‹ Today ›
  moves a quarter at a time (Jan–Mar, Apr–Jun, …).

  Three parts:
    Triage     Active (push forward) · Maintain (keep ticking) · Paused
               (on purpose). Tap an Area to move it to the next column.
    Timeline   one line across the quarter with its fixed dates and
               deadlines: one-off events and tasks due, as markers with
               labels above and below the line that never overlap
               (stackLabels in quarter.js). Time away is a band; today is
               a line. On a phone it scrolls sideways inside its box.
    Outcomes   each active Area's goal for the quarter, and the hours
               tracked on it against three months of its budget.
*/

import { PencilIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { AREA_STATUSES, STATUS_NAMES, liveAreas } from '../lib/areas.js'
import { areaColor } from '../lib/colors.js'
import { addDays, formatHours, formatShortDay } from '../lib/dates.js'
import { monthName } from '../lib/month.js'
import {
  DAY_PX,
  awayBands,
  dayX,
  estimateWidth,
  inRange,
  monthStarts,
  nextStatus,
  outcomeRows,
  quarterHeadline,
  quarterRange,
  stackLabels,
  timelineMarkers,
  weekStarts,
} from '../lib/quarter.js'
import ViewHead, { NavButtons } from './ViewHead.jsx'

const COLUMN_NOTES = { active: 'push forward', maintain: 'keep ticking', paused: 'on purpose' }

// The timeline's rows of labels: two above the line, two below. The
// month names sit in their own strip at the very top, above them all.
const ROW_TOP = [24, 44, 100, 120]
const AXIS_Y = 80

function Triage({ areas, onCycle }) {
  const live = liveAreas(areas)

  return (
    <div className="cols3">
      {AREA_STATUSES.map((status) => {
        const inColumn = live.filter((area) => area.status === status)
        return (
          <Card key={status} className="gap-2 py-3" role="group" aria-label={STATUS_NAMES[status]}>
            <CardHeader className="card-head">
              <CardTitle>
                {STATUS_NAMES[status]} · {inColumn.length}
              </CardTitle>
              <span className="meta">{COLUMN_NOTES[status]}</span>
            </CardHeader>
            <CardContent className="chips">
              {inColumn.length === 0 ? (
                <span className="empty">None</span>
              ) : (
                inColumn.map((area) => (
                  <Button
                    key={area.id}
                    variant="outline"
                    size="sm"
                    className="area-chip justify-start"
                    onClick={() => onCycle(area.id, nextStatus(area.status))}
                    aria-label={`${area.name}, ${STATUS_NAMES[area.status]}. Move to ${STATUS_NAMES[nextStatus(area.status)]}`}
                  >
                    <span className="dot" style={{ backgroundColor: areaColor(area) }} />
                    <span className="area-chip-name">{area.name}</span>
                  </Button>
                ))
              )}
            </CardContent>
          </Card>
        )
      })}
    </div>
  )
}

function Timeline({ tasks, away, range, today }) {
  const width = range.days * DAY_PX
  const markers = timelineMarkers(tasks, range).map((marker) => ({
    ...marker,
    x: dayX(marker.day, range) + DAY_PX / 2,
  }))
  const labels = stackLabels(
    markers.map((marker) => ({ id: marker.id, x: marker.x, width: estimateWidth(marker.label) })),
    { rows: ROW_TOP.length, trackWidth: width },
  )
  const labelFor = (id) => labels.find((label) => label.id === id)
  const bands = awayBands(away, range)

  return (
    <Card className="gap-2 py-3" role="region" aria-label="Fixed dates and deadlines">
      <CardHeader>
        <CardTitle>Fixed dates and deadlines</CardTitle>
      </CardHeader>
      <CardContent>
        {/* Wide content scrolls sideways inside this box, never the page. */}
        <div className="scroll-x">
          <div className="tl" style={{ width: width }}>
            {monthStarts(range).map((day) => (
              <span key={day} className="tl-month" style={{ left: dayX(day, range) }}>
                {monthName(day)}
              </span>
            ))}
            {weekStarts(range).map((day) => (
              <span key={day} className="tl-week" style={{ left: dayX(day, range), top: AXIS_Y - 3 }} aria-hidden="true" />
            ))}
            <span className="tl-axis" style={{ top: AXIS_Y }} aria-hidden="true" />

            {bands.map((band) => (
              <span key={band.id} className="tl-away" style={{ left: band.x, width: band.width, top: AXIS_Y - 6 }} title={`Away · ${band.title}`} />
            ))}

            {inRange(today, range) && (
              <span className="tl-today" style={{ left: dayX(today, range) + DAY_PX / 2 }} aria-hidden="true" />
            )}

            {markers.map((marker) => {
              const label = labelFor(marker.id)
              const spoken = `${marker.label}, ${formatShortDay(marker.day)}`
              const above = label.row >= 0 && label.row < 2
              // The stalk runs from the line to the label's row.
              const labelTop = label.row >= 0 ? ROW_TOP[label.row] : AXIS_Y
              const stalkTop = above ? labelTop + 8 : AXIS_Y
              const stalkHeight = Math.abs((above ? AXIS_Y : labelTop + 8) - stalkTop)
              return (
                <span key={marker.id}>
                  <span
                    className={`tl-mark tl-${marker.kind}`}
                    style={{ left: marker.x - 4, top: AXIS_Y - 4 }}
                    role="img"
                    aria-label={spoken}
                    title={spoken}
                  />
                  {label.side !== 'hidden' && (
                    <>
                      <span className="tl-stalk" style={{ left: marker.x, top: stalkTop, height: stalkHeight }} aria-hidden="true" />
                      <span className="tl-label" style={{ left: label.left, top: labelTop, width: label.width }} aria-hidden="true">
                        {marker.label}
                      </span>
                    </>
                  )}
                </span>
              )
            })}
          </div>
        </div>
        {markers.length === 0 && <p className="empty">No one-off dates or deadlines in this quarter yet.</p>}
        <p className="meta">
          Filled: one-off fixed events · Hollow: deadlines
          {bands.length > 0 && ` · Hatched: away (${bands.map((band) => band.title).join(', ')})`}
        </p>
      </CardContent>
    </Card>
  )
}

function Outcomes({ areas, entries, range, onEditArea }) {
  const rows = outcomeRows(areas, entries, range)

  return (
    <Card className="gap-2 py-3" role="region" aria-label="Outcomes">
      <CardHeader>
        <CardTitle>One outcome per active Area</CardTitle>
      </CardHeader>
      <CardContent>
        {rows.length === 0 ? (
          <p className="empty">No active Areas. Move one up from Maintain.</p>
        ) : (
          <ul className="item-list">
            {rows.map((row) => {
              const behind = row.budget > 0 && row.tracked / row.budget < 0.5
              return (
                <li key={row.area.id} className="item">
                  <span className="dot" style={{ backgroundColor: areaColor(row.area) }} />
                  <span className="item-text">
                    <span>{row.area.name}</span>
                    <span className="meta">{row.area.outcome || 'No outcome yet. What would make this quarter a win?'}</span>
                  </span>
                  <span className={behind ? 'meta num clash-note' : 'meta num'}>
                    {formatHours(row.tracked)} / {row.budget}h
                  </span>
                  <Button variant="ghost" size="icon" onClick={() => onEditArea(row.area.id)} aria-label={`Edit ${row.area.name}`}>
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

function QuarterView({ quarterDay, today, tasks, areas, entries, away, settings, onShiftQuarter, onThisQuarter, onChangeArea, onEditArea }) {
  const range = quarterRange(quarterDay)
  const last = addDays(range.end, -1)

  return (
    <section className="view" aria-label="Quarter">
      <ViewHead
        title={quarterHeadline(areas, settings.activeAreaLimit)}
        sub={`${monthName(range.start)} – ${monthName(last, true)} · tap an Area to move it between active, maintain and paused`}
      >
        <NavButtons unit="quarter" todayName="Go to this quarter" onShift={onShiftQuarter} onToday={onThisQuarter} />
      </ViewHead>

      <Triage areas={areas} onCycle={(id, status) => onChangeArea(id, { status: status })} />
      <Timeline tasks={tasks} away={away} range={range} today={today} />
      <Outcomes areas={areas} entries={entries} range={range} onEditArea={onEditArea} />
    </section>
  )
}

export default QuarterView
