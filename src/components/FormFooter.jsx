/*
  FormFooter.jsx — the bottom of every pop-up form.

  The problem, if there is one (read out by screen readers), then the
  delete buttons on the left, and Cancel and Save or Add on the right.
*/

import { Button } from '@/components/ui/button'

function FormFooter({ error, submitLabel, onCancel, deletes = [] }) {
  return (
    <>
      <p className="field-error" role="alert">
        {error ?? ''}
      </p>
      <div className="modal-footer">
        <span className="modal-footer-left">
          {deletes.map((item) => (
            <Button key={item.label} variant="ghost" className="text-destructive" onClick={item.onClick}>
              {item.label}
            </Button>
          ))}
        </span>
        <Button variant="outline" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit">{submitLabel}</Button>
      </div>
    </>
  )
}

export default FormFooter
