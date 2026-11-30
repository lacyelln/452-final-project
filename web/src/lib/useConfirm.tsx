import { useCallback, useState, type ReactNode } from 'react'
import ConfirmDialog, { type ConfirmOptions } from '../components/ConfirmDialog'

// Replaces window.confirm with the custom dialog. Use it like this:
//   const { confirm, dialog } = useConfirm()
//   if (!(await confirm({ title: 'Delete Jane?', message: '...', confirmLabel: 'Delete' }))) return
// and render {dialog} somewhere in the component's output.
export function useConfirm(): { confirm: (options: ConfirmOptions) => Promise<boolean>; dialog: ReactNode } {
  const [request, setRequest] = useState<{ options: ConfirmOptions; resolve: (confirmed: boolean) => void } | null>(null)

  const confirm = useCallback(
    (options: ConfirmOptions) => new Promise<boolean>((resolve) => setRequest({ options, resolve })),
    [],
  )

  const dialog = request ? (
    <ConfirmDialog
      {...request.options}
      onChoose={(confirmed) => {
        request.resolve(confirmed)
        setRequest(null)
      }}
    />
  ) : null

  return { confirm, dialog }
}
