interface SpinnerProps {
  label?: string
  /** Covers the whole page (used while a long request is running). */
  overlay?: boolean
}

export function Spinner({ label = 'Loading...', overlay = false }: SpinnerProps) {
  return (
    <div className={overlay ? 'spinner-overlay' : 'spinner-page'}>
      <div className="spinner-border text-primary" role="status">
        <span className="visually-hidden">{label}</span>
      </div>
      {!overlay && <p className="mt-3 text-muted">{label}</p>}
    </div>
  )
}
