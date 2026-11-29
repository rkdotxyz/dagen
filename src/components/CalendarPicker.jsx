/*
  CalendarPicker.jsx — which calendars count as busy.

  Your lectures live in a calendar of their own, your birthdays in
  another. Only you know which ones are real claims on your time, so the
  choice is yours rather than guessed. Shown inside the Google Calendar
  card in Areas and settings.
*/

import { Checkbox } from '@/components/ui/checkbox'

function CalendarPicker({ calendars, chosen, onToggle }) {
  if (calendars.length === 0) return <p className="empty">Loading your calendars…</p>

  return (
    <div role="group" aria-label="Busy calendars">
      <p className="meta">Tasks that overlap anything in the ticked calendars are flagged.</p>
      <ul className="template-list">
        {calendars.map((calendar) => (
          <li key={calendar.id} className="template">
            <label className="tentative-toggle">
              {/* Radix's checkbox reports through onCheckedChange. */}
              <Checkbox checked={chosen.includes(calendar.id)} onCheckedChange={() => onToggle(calendar.id)} />
              {calendar.name}
              {calendar.primary && ' (main)'}
            </label>
          </li>
        ))}
      </ul>
    </div>
  )
}

export default CalendarPicker
