import { useEffect, useRef, useState } from 'react'

// Text with a dotted underline; hovering (or focusing) it shows a small tooltip. The tooltip is
// positioned relative to the window (not the element), so it isn't clipped when the text sits
// inside a fixed-size, scrolling card.
export default function HoverTip({ label, tip }: { label: string; tip: string }) {
  const [position, setPosition] = useState<{ top: number; left: number } | null>(null)
  const labelRef = useRef<HTMLSpanElement>(null)
  const visible = position !== null

  function show() {
    const rect = labelRef.current?.getBoundingClientRect()
    if (!rect) return
    // keep it on screen if the text is near the right edge (the tooltip is at most 18rem wide)
    setPosition({ top: rect.bottom + 6, left: Math.max(8, Math.min(rect.left, window.innerWidth - 300)) })
  }

  // A tooltip fixed to the window would drift away from its text if the page scrolled, so hide it.
  useEffect(() => {
    if (!visible) return
    const hide = () => setPosition(null)
    window.addEventListener('scroll', hide, true)
    return () => window.removeEventListener('scroll', hide, true)
  }, [visible])

  return (
    <span
      className="hover-chip"
      tabIndex={0}
      aria-label={`${label}: ${tip}`}
      onMouseEnter={show}
      onMouseLeave={() => setPosition(null)}
      onFocus={show}
      onBlur={() => setPosition(null)}
    >
      <span className="hover-label" ref={labelRef}>{label}</span>
      {position && <span className="hover-tip" style={position} aria-hidden="true">{tip}</span>}
    </span>
  )
}
