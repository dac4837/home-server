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
  tokens: Token[]
}

export interface PhotoDeckResponse {
  /** Card titles the AI read from the photos. */
  cards: string[]
  /** Warnings worth showing the user (e.g. truncated AI output, unknown cards). */
  message: string
  deck: DeckList | null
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
