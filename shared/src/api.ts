// Contracts for JSON exchanged between server and web.

export interface CardImages {
  front: string
  back?: string
}

export interface Token extends CardImages {
  name: string
}

export interface CardMetadata extends CardImages {
  name: string
  tokens?: Token[]
}

export interface DeckCard extends CardMetadata {
  quantity: number
}

export interface DeckList {
  commanders: DeckCard[]
  mainBoard: DeckCard[]
  sideBoard: DeckCard[]
  tokens: Token[]
}

/** A deck the server built from card names. */
export interface DeckResponse {
  /** The deck's title, when the source had one. */
  name?: string
  /** Warnings worth showing the user (e.g. truncated AI output, unknown cards). */
  message: string
  deck: DeckList | null
}

export interface PhotoDeckResponse extends DeckResponse {
  /** Card titles the AI read from the photos. */
  cards: string[]
}

export interface DeckListRequest {
  /** A deck list pasted from a deck-building site: one "4 Shock" line per card. */
  list: string
}

export interface FileEntry {
  name: string
  size: number
  modified: string
}

export interface UploadResponse {
  filename: string
}

export interface ApiErrorBody {
  error: string
}
