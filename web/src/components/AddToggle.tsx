// The round "+" button that shows or hides an add form. The + turns into an × while the form is open.
export default function AddToggle({ open, onToggle, label }: { open: boolean; onToggle: () => void; label: string }) {
  return (
    <button type="button" className="add-toggle" aria-expanded={open} aria-label={label} title={label} onClick={onToggle}>
      +
    </button>
  )
}
