/*
  QuarterAreas.jsx — the quarter, as the bottom part of the Month screen.

  The Month screen shows the calendar quarter its month is in (Oct–Dec),
  with a heading that says how many Areas are active ("6 active Areas
  this quarter, more than 5"). Two parts:

    Triage     Active (push forward) · Maintain (keep ticking) · Paused
               (on purpose). Tap an Area to move it to the next column.
    Outcomes   each active Area's goal for the quarter, and the hours
               done in it (sub-areas included) against three months of its
               budget. Only top-level Areas: sub-areas share their parent's
               status and goal.

  This used to be its own Quarter screen, with a timeline of the
  quarter's dates. The month calendar shows those dates now.
*/

import { PencilIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { AREA_STATUSES, STATUS_NAMES, liveAreas, topAreas } from '../lib/areas.js'
import { areaColor } from '../lib/colors.js'
import { addDays, formatHours } from '../lib/dates.js'
import { monthName } from '../lib/month.js'
import { nextStatus, outcomeRows, quarterHeadline, quarterRange } from '../lib/quarter.js'

const COLUMN_NOTES = { active: 'push forward', maintain: 'keep ticking', paused: 'on purpose' }

function Triage({ areas, onCycle }) {
  const live = topAreas(liveAreas(areas))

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
                    <span className="dot" style={{ backgroundColor: areaColor(area, areas) }} />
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
                  <span className="dot" style={{ backgroundColor: areaColor(row.area, areas) }} />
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

function QuarterAreas({ monthDay, areas, entries, settings, onChangeArea, onEditArea }) {
  const range = quarterRange(monthDay)
  const last = addDays(range.end, -1)

  return (
    <section className="quarter-areas" aria-label="This quarter">
      <div className="section-head">
        <h2 className="section-title">{quarterHeadline(areas, settings.activeAreaLimit)}</h2>
        <p className="subline">
          {monthName(range.start)} – {monthName(last, true)} · tap an Area to move it between active, maintain and paused
        </p>
      </div>
      <Triage areas={areas} onCycle={(id, status) => onChangeArea(id, { status: status })} />
      <Outcomes areas={areas} entries={entries} range={range} onEditArea={onEditArea} />
    </section>
  )
}

export default QuarterAreas
