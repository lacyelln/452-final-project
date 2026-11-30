import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'

export interface ConfirmOptions {
  title: string
  message: string
  confirmLabel: string // e.g. "Delete"
  danger?: boolean // red confirm button (default true, since this is for destructive actions)
}

// A confirmation popup, used through the useConfirm hook. Cancel is focused first so an
// accidental Enter doesn't confirm. Escape, the Cancel button, or a click outside cancels.
export default function ConfirmDialog({
  title,
  message,
  confirmLabel,
  danger = true,
  onChoose,
}: ConfirmOptions & { onChoose: (confirmed: boolean) => void }) {
  const cancelRef = useRef<HTMLButtonElement>(null)
  const onChooseRef = useRef(onChoose)

  useEffect(() => {
    onChooseRef.current = onChoose
  }, [onChoose])

  useEffect(() => {
    const previouslyFocused = document.activeElement as HTMLElement | null
    cancelRef.current?.focus()

    // Capture phase + stopPropagation: if this opened on top of another popup (the settings
    // popup), Escape closes only this dialog, not both.
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation()
        onChooseRef.current(false)
      }
    }
    document.addEventListener('keydown', onKey, true)
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    return () => {
      document.removeEventListener('keydown', onKey, true)
      document.body.style.overflow = previousOverflow
      previouslyFocused?.focus()
    }
  }, [])

  return createPortal(
    <div
      className="confirm-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onChoose(false)
      }}
    >
      <div className="confirm" role="alertdialog" aria-modal="true" aria-labelledby="confirm-title" aria-describedby="confirm-message">
        <h2 id="confirm-title">{title}</h2>
        <p id="confirm-message">{message}</p>
        <div className="confirm-actions">
          <button type="button" ref={cancelRef} className="btn btn-secondary btn-small" onClick={() => onChoose(false)}>
            Cancel
          </button>
          <button type="button" className={danger ? 'btn btn-small btn-danger-solid' : 'btn btn-small'} onClick={() => onChoose(true)}>
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  )
}
