/*
  TopBar.jsx — the strip at the top of every screen, with + Add.

  + Add (or N on a computer) opens the pop-up for a new task. It stays in
  view as the screen scrolls.
*/

import { PlusIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'

function TopBar({ onAdd }) {
  return (
    <div className="top-bar">
      <Button onClick={onAdd} aria-label="Add a task">
        <PlusIcon />
        Add
      </Button>
    </div>
  )
}

export default TopBar
