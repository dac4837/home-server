export type DeckSource = 'list' | 'photos' | 'file'

const SOURCES: { id: DeckSource; label: string }[] = [
  { id: 'list', label: 'A deck list' },
  { id: 'photos', label: 'Photos of my cards' },
  { id: 'file', label: 'An existing deck file' }
]

export function SourceSelector({
  value,
  onChange
}: {
  value: DeckSource
  onChange: (source: DeckSource) => void
}) {
  return (
    <div className="d-flex flex-wrap gap-2 align-items-center mb-3">
      <span className="fw-semibold">I want to generate a deck from...</span>
      {SOURCES.map(({ id, label }) => (
        <button
          key={id}
          type="button"
          className={`btn btn-sm ${value === id ? 'btn-primary' : 'btn-outline-secondary'}`}
          aria-pressed={value === id}
          onClick={() => onChange(id)}
        >
          {label}
        </button>
      ))}
    </div>
  )
}
