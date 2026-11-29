/*
  Modal.jsx — a pop-up over the page, for every add and edit form.

  The page behind is dimmed; clicking it or pressing Escape closes the
  pop-up. role="dialog" and aria-modal tell screen readers that only
  what's inside counts while it's open, and the title names it.

  Built from plain elements on purpose: one small component instead of a
  new dependency.
*/

import { useEffect, useId, useRef } from 'react'

function Modal({ title, onClose, children }) {
  const titleId = useId()
  const box = useRef(null)
  // Kept in a ref so the effect below runs once, not on every redraw.
  // It's brought up to date after each draw, not during one.
  const close = useRef(onClose)
  useEffect(() => {
    close.current = onClose
  })

  useEffect(() => {
    // Where focus was before, to give it back when the pop-up closes.
    const before = document.activeElement
    // The first field gets the cursor; failing that, the pop-up itself.
    const first = box.current?.querySelector('input:not([type=checkbox]), select, textarea')
    ;(first ?? box.current)?.focus()

    function handleKey(event) {
      if (event.key === 'Escape') close.current()
    }
    window.addEventListener('keydown', handleKey)
    return () => {
      window.removeEventListener('keydown', handleKey)
      if (before instanceof HTMLElement) before.focus()
    }
  }, [])

  return (
    <div
      className="overlay"
      // Only a click on the dimmed page itself closes, not one inside.
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div
        ref={box}
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
      >
        <h2 id={titleId} className="modal-title">
          {title}
        </h2>
        {children}
      </div>
    </div>
  )
}

export default Modal
