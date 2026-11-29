/*
  ViewHead.jsx — the top of every screen: the finding as a big title, a
  line of detail under it, and ‹ Today › on the right to move through
  time (named for screen readers: "Previous week", "Next week"...).
*/

import { ChevronLeftIcon, ChevronRightIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'

export function NavButtons({ unit, todayLabel = 'Today', todayName, onShift, onToday }) {
  return (
    <div className="view-nav">
      <Button variant="outline" size="icon" onClick={() => onShift(-1)} aria-label={`Previous ${unit}`}>
        <ChevronLeftIcon />
      </Button>
      <Button variant="outline" onClick={onToday} aria-label={todayName}>
        {todayLabel}
      </Button>
      <Button variant="outline" size="icon" onClick={() => onShift(1)} aria-label={`Next ${unit}`}>
        <ChevronRightIcon />
      </Button>
    </div>
  )
}

function ViewHead({ title, sub, children }) {
  return (
    <div className="view-head">
      <div className="view-title">
        <h1 className="headline">{title}</h1>
        {sub && <p className="subline">{sub}</p>}
      </div>
      {children}
    </div>
  )
}

export default ViewHead
