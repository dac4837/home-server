import { useState, type FormEvent } from 'react'
import { PILES, isMainboardOrSideboard, type PileId } from '../deck/model.ts'
import { BASIC_LANDS } from './basicLands.ts'

export interface CardFormValues {
  name: string
  front: string
  back: string
  pile: PileId
  quantity: number
}

interface CardFormProps {
  mode: 'add' | 'edit'
  initial: CardFormValues
  onSubmit: (values: CardFormValues) => void
  onCancel: () => void
}

// quantity stays as typed text until submit so the field can be cleared while editing
type FormState = Omit<CardFormValues, 'quantity'> & { quantity: string }

export function CardForm({ mode, initial, onSubmit, onCancel }: CardFormProps) {
  const [values, setValues] = useState<FormState>({
    ...initial,
    quantity: String(initial.quantity)
  })
  const [error, setError] = useState<string | null>(null)

  const set = <K extends keyof FormState>(field: K, value: FormState[K]) =>
    setValues((prev) => ({ ...prev, [field]: value }))

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!values.name.trim() || !values.front.trim()) {
      setError('Name and front image are required')
      return
    }
    onSubmit({
      ...values,
      name: values.name.trim(),
      front: values.front.trim(),
      back: values.back.trim(),
      quantity: Math.max(1, Math.floor(Number(values.quantity)) || 1)
    })
  }

  const addsDoubleSidedCopy =
    mode === 'add' && isMainboardOrSideboard(values.pile) && values.back.trim()

  return (
    <form onSubmit={submit} className="card p-3">
      {error && <div className="alert alert-danger py-2">{error}</div>}
      <div className="mb-2">
        <label htmlFor="card-name" className="form-label">
          Name
        </label>
        <input
          id="card-name"
          className="form-control"
          value={values.name}
          onChange={(e) => set('name', e.target.value)}
        />
      </div>
      <div className="mb-2">
        <label htmlFor="card-front" className="form-label">
          Front image URL
        </label>
        <input
          id="card-front"
          className="form-control"
          value={values.front}
          onChange={(e) => set('front', e.target.value)}
        />
      </div>
      <div className="mb-2">
        <label htmlFor="card-back" className="form-label">
          Back image URL (optional)
        </label>
        <input
          id="card-back"
          className="form-control"
          value={values.back}
          onChange={(e) => set('back', e.target.value)}
        />
        {addsDoubleSidedCopy && (
          <div className="form-text text-warning">
            A double-sided copy will also be added to "Double-sided Cards"
          </div>
        )}
      </div>
      {mode === 'add' && (
        <>
          <div className="mb-2">
            <span className="form-label d-block">Basic Land</span>
            <div className="d-flex gap-2">
              {BASIC_LANDS.map((land) => (
                <button
                  key={land.name}
                  type="button"
                  className="land-icon"
                  title={land.name}
                  onClick={() =>
                    setValues((prev) => ({ ...prev, name: land.name, front: land.front, back: '' }))
                  }
                >
                  <img src={land.icon} alt={land.name} />
                </button>
              ))}
            </div>
          </div>
          <div className="mb-2">
            <label htmlFor="card-quantity" className="form-label">
              Quantity
            </label>
            <input
              id="card-quantity"
              type="number"
              min={1}
              className="form-control"
              value={values.quantity}
              onChange={(e) => set('quantity', e.target.value)}
            />
          </div>
        </>
      )}
      <div className="mb-2">
        <label htmlFor="card-pile" className="form-label">
          Pile
        </label>
        <select
          id="card-pile"
          className="form-select"
          value={values.pile}
          onChange={(e) => set('pile', e.target.value as PileId)}
        >
          {PILES.map(({ id, title }) => (
            <option key={id} value={id}>
              {title}
            </option>
          ))}
        </select>
      </div>
      <div className="d-grid gap-2">
        <button type="submit" className="btn btn-primary">
          {mode === 'edit' ? 'Save Changes' : 'Add Card'}
        </button>
        <button type="button" className="btn btn-secondary" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  )
}
