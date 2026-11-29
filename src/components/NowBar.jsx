/*
  NowBar.jsx — what you're doing right now, at the top of every screen.

  A pulsing dot while a timer runs, "Now" and what it is (with its Area),
  a big clock counting up (HH:MM:SS), and one button that does the next
  sensible thing:
    Stop       while a timer runs
    Resume     with nothing running, restarts what you tracked last
    Log time   with nothing tracked yet, opens the form to log time
  and "+ Add" for anything new (the N key does the same).

  The clock is the only thing this component owns: a tick every second.
  The timer itself lives in App and is saved, so closing the app doesn't
  lose it.
*/

import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { findArea } from '../lib/areas.js'
import { elapsedSeconds, formatClock } from '../lib/timer.js'

function NowBar({ timer, areas, last, onStop, onResume, onLogTime, onAdd }) {
  // Redraw once a second while something runs. Until the first tick the
  // clock may read a moment early; elapsedSeconds never goes below zero.
  const [now, setNow] = useState(() => new Date())

  useEffect(() => {
    if (!timer) return
    const tick = setInterval(() => setNow(new Date()), 1000)
    return () => clearInterval(tick)
  }, [timer])

  const area = timer ? findArea(areas, timer.areaId) : null

  return (
    <div className={timer ? 'now-bar running' : 'now-bar'} role="region" aria-label="Now">
      <span className="pulse" aria-hidden="true" />
      <div className="now-what">
        <span className="now-label">Now</span>
        <span className="now-task">
          {timer ? `${timer.label}${area ? ` · ${area.name}` : ''}` : 'Nothing running'}
        </span>
      </div>
      {/* tabular numbers keep the clock from jiggling as digits change */}
      <span className="now-clock" aria-label="Time so far">
        {timer ? formatClock(elapsedSeconds(timer, now)) : '00:00:00'}
      </span>
      {timer ? (
        <Button variant="outline" onClick={onStop}>
          Stop
        </Button>
      ) : last ? (
        <Button variant="outline" onClick={onResume} aria-label={`Resume ${last.label}`}>
          Resume
        </Button>
      ) : (
        <Button variant="outline" onClick={onLogTime}>
          Log time
        </Button>
      )}
      <Button onClick={onAdd} aria-keyshortcuts="N" title="Add anything (N)">
        + Add
      </Button>
    </div>
  )
}

export default NowBar
