/*
  SettingsView.jsx — Areas and settings, a screen of its own.

    Areas         a table of every Area: life area, status, budget per
                  month, when you last worked on it, and Edit. Archived
                  Areas sit greyed at the bottom, with Restore.
    Planning      free hours per day, the active Area limit, rollover
    Calendar      which Google calendars count as busy (signing in is at
                  the bottom of the rail; on a phone, here too)
    Your data     copy or import the whole planner, or start empty
    Old chores    only if you have plain repeating chores from before
                  (new ones aren't made any more: use a weekly Event)

  Adding and editing Areas happens in the pop-up (AreaForm.jsx).
*/

import { PencilIcon, XIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { NativeSelect } from '@/components/ui/native-select'
import { Switch } from '@/components/ui/switch'
import { getLifeArea } from '../config.js'
import { STATUS_NAMES, formatLastWorked, lastWorkedOn } from '../lib/areas.js'
import { areaColor } from '../lib/colors.js'
import { WEEKDAY_NAMES, formatDuration } from '../lib/dates.js'
import AccountBox from './AccountBox.jsx'
import CalendarPicker from './CalendarPicker.jsx'
import DataSection from './DataSection.jsx'
import ViewHead from './ViewHead.jsx'

// Half-hour steps from 0 to 16 hours, for the free-hours lists.
const HOUR_OPTIONS = Array.from({ length: 33 }, (_, index) => index / 2)
const LIMIT_OPTIONS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]

function AreasTable({ areas, entries, onEdit, onAdd, onRestore }) {
  const live = areas.filter((area) => !area.archived)
  const archived = areas.filter((area) => area.archived)

  const row = (area) => (
    <tr key={area.id} className={area.archived ? 'archived' : undefined}>
      <td>
        <span className="dot" style={{ backgroundColor: areaColor(area) }} />
        {area.name}
      </td>
      <td>{getLifeArea(area.life).name}</td>
      <td>{area.archived ? 'Archived' : STATUS_NAMES[area.status]}</td>
      <td className="num">{area.monthlyBudgetHours}h</td>
      <td className="meta">{formatLastWorked(lastWorkedOn(area.id, entries))}</td>
      <td className="num">
        {area.archived ? (
          <Button size="sm" variant="outline" onClick={() => onRestore(area.id)} aria-label={`Restore ${area.name}`}>
            Restore
          </Button>
        ) : (
          <Button variant="ghost" size="icon" onClick={() => onEdit(area.id)} aria-label={`Edit ${area.name}`}>
            <PencilIcon />
          </Button>
        )}
      </td>
    </tr>
  )

  return (
    <Card className="gap-2 py-3" role="region" aria-label="Areas">
      <CardHeader className="card-head">
        <CardTitle>Areas</CardTitle>
        <Button size="sm" variant="outline" onClick={onAdd}>
          + Area
        </Button>
      </CardHeader>
      <CardContent>
        {areas.length === 0 ? (
          <p className="empty">
            No Areas yet. Add the things you&apos;re involved in: a course, a project, the job search.
          </p>
        ) : (
          // The table scrolls sideways on a narrow phone, not the page.
          <div className="scroll-x">
            <table className="table">
              <thead>
                <tr>
                  <th>Area</th>
                  <th>Life area</th>
                  <th>Status</th>
                  <th className="num">Budget / month</th>
                  <th>Last worked</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {live.map(row)}
                {archived.map(row)}
              </tbody>
            </table>
          </div>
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

// Plain repeating chores made before the Horizon layout. They keep
// working; this is where to stop one.
function OldChores({ rules, onDelete }) {
  if (rules.length === 0) return null

  return (
    <Card className="gap-2 py-3" role="region" aria-label="Repeating chores">
      <CardHeader>
        <CardTitle>Repeating chores</CardTitle>
      </CardHeader>
      <CardContent>
        <p className="meta">
          Chores from before. They keep coming back; delete one to stop it. For something new that
          repeats, add a weekly Event.
        </p>
        <ul className="item-list">
          {rules.map((rule) => (
            <li key={rule.id} className="item">
              <span className="item-text">
                <span>{rule.title}</span>
                <span className="meta">
                  {rule.repeat === 'daily' ? 'Daily' : `Every ${WEEKDAY_NAMES[rule.weekday]}`} at {rule.time} ·{' '}
                  {formatDuration(rule.durationMin)}
                </span>
              </span>
              <Button
                variant="ghost"
                size="icon"
                className="text-destructive hover:text-destructive"
                onClick={() => onDelete(rule.id)}
                aria-label={`Delete the ${rule.title} chore`}
              >
                <XIcon />
              </Button>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  )
}

function SettingsView({
  areas,
  tasks,
  entries,
  templates,
  settings,
  activeCount,
  account,
  calendar,
  onEditArea,
  onAddArea,
  onRestoreArea,
  onChangeSettings,
  onDeleteRule,
  getExport,
  onImport,
  onClear,
}) {
  return (
    <section className="view" aria-label="Areas and settings">
      <ViewHead
        title="Areas and settings"
        sub={`${areas.filter((area) => !area.archived).length} Areas · ${tasks.length} tasks · ${entries.length} time entries`}
      />

      <AreasTable areas={areas} entries={entries} onEdit={onEditArea} onAdd={onAddArea} onRestore={onRestoreArea} />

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
              <CalendarPicker calendars={calendar.calendars} chosen={calendar.chosen} onToggle={calendar.onToggle} />
            ) : (
              <p className="empty desktop-only">Sign in with Google at the bottom of the menu to choose which calendars count as busy.</p>
            )}
          </CardContent>
        </Card>

        <Card className="gap-2 py-3" role="region" aria-label="Your data">
          <CardHeader>
            <CardTitle>Your data</CardTitle>
          </CardHeader>
          <CardContent>
            <DataSection getExport={getExport} onImport={onImport} onClear={onClear} />
          </CardContent>
        </Card>

        <OldChores rules={templates.filter((rule) => !rule.fixed)} onDelete={onDeleteRule} />
      </div>
    </section>
  )
}

export default SettingsView
