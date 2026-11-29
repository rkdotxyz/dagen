/*
  Rail.jsx — the screens, down the left side (on a phone, a row along
  the top).

  From the widest horizon to the narrowest: Quarter, Month, Week, Day,
  then All tasks, Insights (the mirror) and Areas and settings. Each tab
  carries a small note of where that screen is ("W48", "Nov", "12 open"),
  the legend explains the colours, and the line at the bottom says
  where your planner is saved. On a phone the legend and that line are
  hidden to save room.
*/

import { LIFE_AREAS, TABS } from '../config.js'

function Rail({ tab, notes, saved, onChange }) {
  return (
    <nav className="rail" aria-label="Views">
      <div className="brand">
        <span className="brand-ring" aria-hidden="true" />
        Dagen
      </div>

      {TABS.map((item) => (
        <button
          key={item.id}
          type="button"
          className={item.id === tab ? 'rail-tab on' : 'rail-tab'}
          // aria-current tells a screen reader which screen you're on.
          aria-current={item.id === tab ? 'page' : undefined}
          aria-label={item.name}
          onClick={() => onChange(item.id)}
        >
          <span>{item.name}</span>
          {notes[item.id] && <small aria-hidden="true">{notes[item.id]}</small>}
        </button>
      ))}

      <div className="rail-foot">
        <ul className="legend" aria-label="Colours">
          {LIFE_AREAS.map((life) => (
            <li key={life.id}>
              <span className="dot" style={{ backgroundColor: life.hex }} />
              {life.name}
            </li>
          ))}
          <li>
            <span className="dot fixed-swatch" />
            Fixed event
          </li>
        </ul>
        <p className="sync">{saved}</p>
      </div>
    </nav>
  )
}

export default Rail
