import type { Card } from '../deck/model.ts'
import { CardThumbnail } from './CardThumbnail.tsx'

export interface CardActions {
  onEdit: (card: Card) => void
  onArtOptions: (card: Card) => void
  onRemove: (card: Card) => void
}

export function CardRow({ card, onEdit, onArtOptions, onRemove }: { card: Card } & CardActions) {
  return (
    <li className="d-flex align-items-center gap-3 mb-3">
      <div className="d-flex">
        <CardThumbnail src={card.front} alt={card.name} />
        {card.back && <CardThumbnail src={card.back} alt={`${card.name} back`} />}
      </div>
      <span>{card.name}</span>
      <div className="d-flex gap-1">
        <button
          type="button"
          className="btn btn-sm btn-outline-secondary"
          onClick={() => onEdit(card)}
        >
          Edit
        </button>
        <button
          type="button"
          className="btn btn-sm btn-outline-primary"
          onClick={() => onArtOptions(card)}
        >
          Art Options
        </button>
        <button
          type="button"
          className="btn btn-sm btn-outline-danger"
          onClick={() => onRemove(card)}
        >
          Remove
        </button>
      </div>
    </li>
  )
}
