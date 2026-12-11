---
applyTo: 'web/src/features/magic/**,server/src/services/card*.ts,server/src/services/deckBuilder.ts,server/src/routes/magic.ts,server/scripts/**,shared/src/**'
---

# Magic: The Gathering deck tools

The `/magic` page builds deck files for the game Tabletop Simulator (TTS). Card images come
from Scryfall.

## Data flow

1. **Server:** card names come from a pasted deck list (`parseDeckList` in
   `deckListParser.ts`) or from photos, which the AI reads into card titles
   (`cardRecognizer.ts`, Gemini; repeated names become quantities with `countCardNames`).
   `buildDeck` resolves each name through `cardCatalog.ts` and returns a `DeckList`
   (`shared/src/api.ts`) with the mainboard, sideboard and their tokens. Photos only fill the
   mainboard. Names it can't find are reported in `message`; they don't fail the request.
2. **Web:** `deckFromList()` turns the `DeckList` into the editor's `Deck`
   (`deck/model.ts`): `Record<PileId, Card[]>`, where every physical copy is its own `Card`
   with a UUID.
3. Edits are **pure, immutable functions** in `deck/model.ts` (`addCards`, `updateCard`,
   `removeCard`, `changeArt`). Components never touch TTS JSON.
4. TTS JSON exists only at the edges: `toTabletop()` on export and `fromTabletop()` on import
   (`deck/tabletop.ts`).

## Deck rules (unit tested; keep `deckFromList` and `addCards` consistent)

- Piles: `mainboard`, `sideboard`, `commander`, `tokens`, `double` (double-sided cards).
- **Double-faced cards:** every copy in the mainboard or sideboard (`isMainboardOrSideboard`)
  goes in _without_ a back, so it shows the standard card back and shuffles normally. One extra
  copy _with_ its back goes in the `double` pile, so it can be flipped in play.
- `changeArt` keeps a card's current back if the new printing has none. A card without a back
  (such as the mainboard copy of a double-faced card) never gains one.

## TTS format (`deck/tabletop.ts`)

- Card objects are `Name: 'CardCustom'`; piles are `Name: 'DeckCustom'`.
- CustomDeck key `n` corresponds to `CardID` `n * 100`. Every card gets its own 1x1 image
  entry. Decks that use image sheets (`NumWidth * NumHeight > 1`) are rejected on import.
- Cards without a custom back use `DEFAULT_BACK` (an imgur URL); on import, that URL means "no
  back".
- Export layout, left to right with 2.2 spacing: mainboard (face down), double, commander,
  tokens (face up), sideboard (face down). Empty piles are skipped, and a one-card pile is
  exported as a single `CardCustom` object.
- On import, piles are sorted by keywords in their title (`commander`, `token`, `double`,
  `sideboard`, otherwise mainboard). Double-encoded JSON from old clipboard exports is accepted.
- **Deck name:** an optional field shown once a deck is loaded. It is the downloaded file's
  name (`exportFileName` in `deckFile.ts`, which strips characters invalid in file names), and
  without one the file is `deck-<timestamp>.json`. It starts from the list's title or the
  uploaded file's name.
- Files we can't use throw `DeckFormatError`; `MagicPage` shows its message to the user and a
  generic one for anything else (e.g. invalid JSON).

## Scryfall

- **Server lookups:** first `data/card-cache.json`, keyed by card name and looked up without
  regard to case. It is reloaded when the file's modification time changes and is built
  periodically (cron) by `npm run build-cache` from Scryfall bulk data. Preferred printings are set in
  `server/scripts/customCardArt.ts`, and `Front // Back` cards are also indexed by each face
  name. `buildDeck` looks the whole deck up in one `lookupAll` call. Names missing from the
  cache are fetched together from Scryfall's `/cards/collection` (up to 75 per request, front
  face names match), with their tokens in one more batch by id; only names that still don't
  match (typos) get a single fuzzy `/cards/named` search. Don't go back to one request per card:
  a deck of new cards trips Scryfall's rate limit (HTTP 429). A stale cache causes exactly that,
  so keep `npm run build-cache` on its cron.
- `lib/scryfallClient.ts` sends the User-Agent header Scryfall requires, spaces requests at
  least 100 ms apart, retries short 429 waits, and turns a long one into a 503 "try again in a
  minute" for the user.
- **Web art picker:** queries `/cards/search` directly, following `next_page` until
  `has_more` is false.
- Use `getCardImages(card, size)` from `@home/shared` for front/back URLs. Double-faced cards
  keep their images on `card_faces`; split cards have faces but a single image on
  `image_uris`. `thumbnailUrl()` swaps `/large/` for `/small/`.

## Deck lists

- One parser reads lists from every supported site (TappedOut, Wizards/MTG Arena, Moxfield,
  MTGGoldfish, mtg.wtf, Archidekt) without asking which one. A card line starts with a
  quantity (`4` or `4x`); any other line is a section header, and a header containing
  "sideboard" starts the sideboard. With no header, a blank line after the first cards starts
  the sideboard (MTGGoldfish). Archidekt tags a card `[Sideboard,...]` instead.
- **Commanders** (there can be several) go in `DeckList.commanders`, which `deckFromList` puts in
  the commander pile. They are marked by a "Commander" header (TappedOut), a `[Commander...]` tag
  (Archidekt) or a `COMMANDER:` line prefix (mtg.wtf). Other sites don't mark them, so those
  cards land in the mainboard and can be moved in the editor.
- Set codes, collector numbers, foil markers and `[...]` tags are dropped; quantities of
  repeated names are added up. Names are otherwise kept as written: Scryfall's fuzzy search
  handles typos and `Front` vs `Front // Back`, and the deck uses the name Scryfall returns.
- A title line (TappedOut's `Name ...`, mtg.wtf's `// NAME: ...`) is returned as `name` and
  pre-fills the deck name on the page.
- The endpoint is public and rate-limited, and accepts at most `settings.deckList.maxCards`
  different names because each cache miss is a Scryfall request.

## AI photos

- The model and prompt come from `.env` (`AI_MODEL_NAME` and `AI_PROMPT`, both required when
  `GEMINI_API_KEY` is set). The response is forced to a JSON array of strings.
- Up to `MAX_DECK_PHOTOS` images (shared limit) are held in memory; nothing is written to disk.
- The endpoint is public but rate-limited, because each call costs money.
