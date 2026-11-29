/*
  Rail.jsx — the screens, down the left side (on a phone, a row along
  the top).

  Two groups of screens:
    the calendar      Day · Week · Month (the month also holds the quarter)
    everything else   All tasks · Insights · Areas and settings
  Each tab carries a small note of where that screen is ("Sun 29", "W48",
  "Nov", "12 open").

  At the bottom: the legend for the colours, and the account box (one
  Google sign-in for your account and Google Calendar). On a phone both
  are hidden to save room; Areas and settings has the account box there.
*/

import { LIFE_AREAS, TABS } from '../config.js'
import AccountBox from './AccountBox.jsx'

const GROUPS = [
  { id: 'plan', name: 'Calendar' },
  { id: 'more', name: 'More' },
]

function Rail({ tab, notes, account, onChange }) {
  return (
    <div className="rail">
      <div className="brand">
        <span className="brand-ring" aria-hidden="true" />
        Dagen
      </div>

      <nav className="rail-nav" aria-label="Views">
        {GROUPS.map((group) => (
          <div key={group.id} className="rail-group" role="group" aria-label={group.name}>
            {TABS.filter((item) => item.group === group.id).map((item) => (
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
          </div>
        ))}
      </nav>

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
        <AccountBox {...account} />
      </div>
    </div>
  )
}

export default Rail
