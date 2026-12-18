---
applyTo: 'web/src/features/magic/**,server/src/services/card*.ts,server/src/services/deckBuilder.ts,server/src/routes/magic.ts,server/src/routes/cardImages.ts,server/scripts/**,shared/src/**'
---

# Magic: The Gathering deck tools

The `/magic` page builds deck files for the game Tabletop Simulator (TTS). Card data comes
from Scryfall. Scryfall blocks TTS, so the images in deck files are served by this server (see
"Card images" below).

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
- Card images in the editor are usually our own paths (`/magic/<id>?name=...`); `toTabletop`
  prefixes them with the site's address (`VITE_PUBLIC_URL`, else the page's origin), because
  TTS needs full URLs. Other URLs are exported as they are.
- Cards without a custom back use `DEFAULT_BACK` (an imgur URL); on import, that URL means "no
  back".
- Export layout, left to right with 2.2 spacing: mainboard (face down), commander, tokens,
  double (face up), sideboard (face down). Empty piles are skipped, and a one-card pile is
  exported as a single `CardCustom` object.
- On import, piles are sorted by keywords in their title (`commander`, `token`, `double`,
  `sideboard`, otherwise mainboard). Double-encoded JSON from old clipboard exports is accepted.
  Scryfall image URLs (any host or size) are replaced with our paths by the id in the URL, so
  re-saving an old deck fixes it; custom URLs are kept.
- **Deck name:** an optional field shown once a deck is loaded. It is the downloaded file's
  name (`exportFileName` in `deckFile.ts`, which strips characters invalid in file names), and
  without one the file is `deck-<timestamp>.json`. It starts from the list's title or the
  uploaded file's name.
- Files we can't use throw `DeckFormatError`; `MagicPage` shows its message to the user and a
  generic one for anything else (e.g. invalid JSON).

## Card images (Cloudflare R2)

- Decks use Scryfall's `normal` image size. `hostedCardImages(card)` (`@home/shared`) gives a
  card's image paths: `/magic/<Scryfall id>?name=<slug>` and `/magic/<id>/back?name=<slug>`.
  Each printing (alternate art included) has its own id. The name is only for people reading
  the URL. These URLs live on in exported deck files, so keep them working.
- `routes/cardImages.ts` redirects them to a link into the private `R2_MAGIC_BUCKET` that
  expires after `settings.cardImages.linkTtlSeconds` (24 h); TTS caches the image under our URL.
  `services/cardImages.ts` copies an image from Scryfall (`/cards/<id>`, then the image) when
  the bucket doesn't have it, and remembers which high-resolution keys exist. Bucket keys are
  `normal/<front|back>/<id>.jpg`.
- **Low-resolution scans** (Scryfall's `image_status` other than `highres_scan`, common for
  newly announced cards) are copied on demand under `lowres/normal/...` instead, and only used
  until the high-resolution key exists.
- `npm run sync-cards` (cron) uploads the high-resolution images of every printing in the card
  index, plus tokens, that the bucket doesn't list yet. It also lists `lowres/` and, for each
  card Scryfall now has a high-resolution scan of, uploads that and deletes the low-resolution
  copy. A high-resolution image is never replaced; delete it in R2 to refresh it.
- The web editor shows our hosted images (which also gets them into the bucket before export).
  The art picker previews come straight from Scryfall; only the printing picked switches to
  our path, so browsing printings uploads nothing.

## Scryfall

- **Server lookups:** first `data/card-index.json`, keyed by card name and looked up without
  regard to case, holding our image paths. It is reloaded when the file's modification time
  changes and is built periodically (cron) by `npm run sync-cards` from Scryfall bulk data.
  `Front // Back` cards are also indexed by each face name. `buildDeck` looks the whole deck
  up in one `lookupAll` call. Names missing from the index are fetched together from
  Scryfall's `/cards/collection` (up to 75 per request, front face names match), with their
  tokens in one more batch by id; only names that still don't match (typos) get a single fuzzy
  `/cards/named` search. Don't go back to one request per card:
  a deck of new cards trips Scryfall's rate limit (HTTP 429). A stale index causes exactly that,
  so keep `npm run sync-cards` on its cron.
- **Preferred printings** (name -> Scryfall id) are in `CUSTOM_CARD_ART`
  (`shared/src/customCardArt.ts`). `lookupAll` swaps them in for every card (`withCustomArt`),
  from the index or from Scryfall, so deck lists and photos always use them; the art picker can
  still change a card. The "Add Card" basic land buttons use them too, and `sync-cards` uploads
  their images and fails on a name or id it can't find.
- `lib/scryfallClient.ts` sends the User-Agent header Scryfall requires, spaces requests at
  least 100 ms apart, retries short 429 waits, and turns a long one into a 503 "try again in a
  minute" for the user.
- **Web art picker:** queries `/cards/search` directly, following `next_page` until
  `has_more` is false.
- Use `getCardImages(card, size)` from `@home/shared` for Scryfall's front/back URLs (default
  `normal`) and `hostedCardImages(card)` for ours. Double-faced cards keep their images on
  `card_faces`; split cards have faces but a single image on `image_uris`.

## Deck lists

- One parser reads lists from every supported site (TappedOut, Wizards/MTG Arena, Moxfield,
  MTGGoldfish, mtg.wtf, Archidekt) without asking which one. A card line starts with a
  quantity (`4` or `4x`); any other line is a section header, and a header containing
  "sideboard" starts the sideboard. In a list with no section headers besides "Commander"
  (MTGGoldfish), a blank line after the main deck's cards starts the sideboard; a blank line
  always ends a Commander section. Archidekt tags a card `[Sideboard,...]` instead.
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
  different names (each name missing from the card index is a Scryfall request) and
  `maxCopies` cards in total (each copy becomes its own card in the editor).

## AI photos

- The model and prompt come from `.env` (`AI_MODEL_NAME` and `AI_PROMPT`, both required when
  `GEMINI_API_KEY` is set). The response is forced to a JSON array of strings.
- Up to `MAX_DECK_PHOTOS` images (shared limit) are held in memory; nothing is written to disk.
- The endpoint is public but rate-limited, because each call costs money.
