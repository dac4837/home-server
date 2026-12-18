import { describe, expect, it } from 'vitest'
import { parseDeckList } from './deckListParser.ts'

// The same deck as exported by each supported site
const FORMATS: Record<string, string[]> = {
  tappedout: [
    'About',
    'Name Challenger Deck 2021: Mono-Red Aggro',
    '',
    '',
    'Deck',
    '4x Akoum Hellhound (ZNR) 133',
    '4x Bonecrusher Giant (ELD) 115',
    '2x Castle Embereth (ELD) 239',
    '6x Mountain (M21) 269',
    '5x Mountain (M21) 270',
    '5x Mountain (M21) 271',
    '2x Shatterskull Smashing (ZNR) 161',
    '',
    'Sideboard',
    '4x Redcap Melee (ELD) 135',
    '2x Soul-Guide Lantern (THB) 237',
    ''
  ],
  wizards: [
    'Deck',
    '4 Akoum Hellhound',
    '4 Bonecrusher Giant',
    '2 Castle Embereth',
    '16 Mountain',
    '2 Shatterskull Smashing',
    '',
    'Sideboard',
    '4 Redcap Melee',
    '2 Soul-Guide Lantern'
  ],
  moxfield: [
    '4 Akoum Hellhound (ZNR) 133',
    '4 Bonecrusher Giant // Stomp (ELD) 115',
    '2 Castle Embereth (ELD) 239 *F*',
    '16 Mountain (TLA) 285',
    '2 Shatterskull Smashing // Shatterskull, the Hammer Pass (ZNR) 161',
    '',
    'SIDEBOARD:',
    '4 Redcap Melee (ELD) 135',
    '2 Soul-Guide Lantern (THB) 237'
  ],
  goldfish: [
    '4 Akoum Hellhound',
    '4 Bonecrusher Giant',
    '2 Castle Embereth',
    '16 Mountain',
    '2 Shatterskull Smashing',
    '',
    '4 Redcap Melee',
    '2 Soul-Guide Lantern'
  ],
  'mtg-wtf': [
    '// NAME: Mono-Red Aggro - Challenger Decks 2021 Challenger Deck',
    '// URL: http://mtg.wtf/deck/q05/mono-red-aggro',
    '4 Akoum Hellhound [ZNR:133]',
    '4 Bonecrusher Giant // Stomp [ELD:115a]',
    '2 Castle Embereth [ELD:239]',
    '16 Mountain [KHM:397]',
    '2 Shatterskull Smashing [ZNR:161a]',
    '',
    'Sideboard',
    '4 Redcap Melee [ELD:135]',
    '2 Soul-Guide Lantern [THB:237]'
  ],
  archidekt: [
    '4x Akoum Hellhound (znr) 133 [Landfall]',
    '4x Bonecrusher Giant // Stomp (eld) 115 [Removal]',
    '2x Castle Embereth (eld) 239 [Land]',
    '16x Mountain (tla) 285 [Land]',
    '4x Redcap Melee (eld) 135 [Sideboard,Removal]',
    '2x Shatterskull Smashing // Shatterskull, the Hammer Pass (znr) 161 [Removal]',
    '2x Soul-Guide Lantern (thb) 237 [Sideboard,Removal]'
  ]
}

// Sites differ on "Front // Back" names; Scryfall resolves either form.
const frontNames = (cards: { name: string; quantity: number }[]) =>
  cards.map(({ name, quantity }) => ({ name: name.split(' // ')[0], quantity }))

describe('parseDeckList', () => {
  it.each(Object.entries(FORMATS))('reads %s lists', (_site, lines) => {
    const { mainBoard, sideBoard } = parseDeckList(lines.join('\n'))

    expect(frontNames(mainBoard)).toEqual([
      { name: 'Akoum Hellhound', quantity: 4 },
      { name: 'Bonecrusher Giant', quantity: 4 },
      { name: 'Castle Embereth', quantity: 2 },
      { name: 'Mountain', quantity: 16 },
      { name: 'Shatterskull Smashing', quantity: 2 }
    ])
    expect(frontNames(sideBoard)).toEqual([
      { name: 'Redcap Melee', quantity: 4 },
      { name: 'Soul-Guide Lantern', quantity: 2 }
    ])
  })

  it('keeps full double-faced names for Scryfall to resolve', () => {
    const { mainBoard } = parseDeckList('4 Bonecrusher Giant // Stomp (ELD) 115')
    expect(mainBoard).toEqual([{ name: 'Bonecrusher Giant // Stomp', quantity: 4 }])
  })

  it('combines repeated names regardless of case', () => {
    const { mainBoard } = parseDeckList('2 Island\n1 Sol Ring\n3 island (KHM) 394')
    expect(mainBoard).toEqual([
      { name: 'Island', quantity: 5 },
      { name: 'Sol Ring', quantity: 1 }
    ])
  })

  it('handles Windows line endings and etched markers', () => {
    const { mainBoard, sideBoard } = parseDeckList('1 Sol Ring (C21) 263 *E*\r\n\r\n1 Negate\r\n')
    expect(mainBoard).toEqual([{ name: 'Sol Ring', quantity: 1 }])
    expect(sideBoard).toEqual([{ name: 'Negate', quantity: 1 }])
  })

  it('keeps parentheses that are part of a card name', () => {
    const { mainBoard } = parseDeckList('1 B.F.M. (Big Furry Monster)')
    expect(mainBoard).toEqual([{ name: 'B.F.M. (Big Furry Monster)', quantity: 1 }])
  })

  it('stays in the sideboard across further blank lines', () => {
    const { sideBoard } = parseDeckList('1 Shock\n\nSideboard\n1 Negate\n\n1 Duress')
    expect(sideBoard.map((card) => card.name)).toEqual(['Negate', 'Duress'])
  })

  it('keeps cards under an explicit header in that section across blank lines', () => {
    expect(parseDeckList('Deck\n1 Shock\n\n1 Island')).toMatchObject({
      mainBoard: [{ name: 'Shock' }, { name: 'Island' }],
      sideBoard: []
    })
    expect(parseDeckList('Commander\n1 Atraxa\n\nDeck\n\n1 Island')).toMatchObject({
      mainBoard: [{ name: 'Island' }],
      sideBoard: []
    })
  })

  it('ignores lines without a quantity and zero quantities', () => {
    expect(parseDeckList('Island\nSol Ring\n0 Negate')).toEqual({
      commanders: [],
      mainBoard: [],
      sideBoard: []
    })
  })

  describe('commanders', () => {
    const names = (cards: { name: string }[]) => cards.map((card) => card.name)

    it('reads a TappedOut Commander section', () => {
      const list = [
        'About',
        'Name Ally spells',
        '',
        'Commander',
        '1x Sokka, Tenacious Tactician (TLA) 242',
        '',
        'Deck',
        '1x Aang, Swift Savior (TLA) 204',
        '1x Allied Teamwork (TLE) 213'
      ].join('\n')

      const result = parseDeckList(list)

      expect(result.name).toBe('Ally spells')
      expect(result.commanders).toEqual([{ name: 'Sokka, Tenacious Tactician', quantity: 1 }])
      expect(names(result.mainBoard)).toEqual(['Aang, Swift Savior', 'Allied Teamwork'])
      expect(result.sideBoard).toEqual([])
    })

    it('reads the Archidekt Commander tag', () => {
      const list = [
        '1x Jean-Luc Picard, Luminary (trc) 3 [Commander{top}]',
        '1x Julian Bashir, Frontier Doctor (trc) 21 [Creature]'
      ].join('\n')

      const result = parseDeckList(list)

      expect(names(result.commanders)).toEqual(['Jean-Luc Picard, Luminary'])
      expect(names(result.mainBoard)).toEqual(['Julian Bashir, Frontier Doctor'])
    })

    it('reads the mtg.wtf COMMANDER: prefix and name', () => {
      const list = [
        '// NAME: Federation Fleet - Star Trek Commander Commander Deck',
        '// URL: http://mtg.wtf/deck/trc/federation-fleet',
        '// DATE: 2026-11-13',
        'COMMANDER: 1 Jean-Luc Picard, Luminary [TRC:3] [foil]',
        '1 Captain Janeway, Endgame [TRC:84]',
        "1 Ambassador K'Ehleyr [TRC:9]"
      ].join('\n')

      const result = parseDeckList(list)

      expect(result.name).toBe('Federation Fleet - Star Trek Commander Commander Deck')
      expect(result.commanders).toEqual([{ name: 'Jean-Luc Picard, Luminary', quantity: 1 }])
      expect(names(result.mainBoard)).toEqual(['Captain Janeway, Endgame', "Ambassador K'Ehleyr"])
    })

    it('supports several commanders', () => {
      const header = parseDeckList(
        'Commander\n1 Thrasios (TSR) 1\n1 Tymna (TSR) 2\n\nDeck\n1 Island'
      )
      expect(names(header.commanders)).toEqual(['Thrasios', 'Tymna'])

      const prefixed = parseDeckList('COMMANDER: 1 Thrasios\nCOMMANDER: 1 Tymna\n1 Island')
      expect(names(prefixed.commanders)).toEqual(['Thrasios', 'Tymna'])
      expect(names(prefixed.mainBoard)).toEqual(['Island'])
    })

    it('returns to the main deck after a Commander section with no Deck header', () => {
      const result = parseDeckList("Commander:\n1 Atraxa, Praetors' Voice\n\n1 Island\n1 Sol Ring")
      expect(names(result.commanders)).toEqual(["Atraxa, Praetors' Voice"])
      expect(names(result.mainBoard)).toEqual(['Island', 'Sol Ring'])
      expect(result.sideBoard).toEqual([])
    })

    it('can combine a commander with a sideboard', () => {
      const result = parseDeckList('Commander\n1 Atraxa\n\nDeck\n1 Island\n\nSideboard\n1 Negate')
      expect(names(result.commanders)).toEqual(['Atraxa'])
      expect(names(result.mainBoard)).toEqual(['Island'])
      expect(names(result.sideBoard)).toEqual(['Negate'])
    })

    it('does not treat a card named like a commander header as one', () => {
      const result = parseDeckList('1 Commander Escape\n1 Commander Liara Portyr')
      expect(result.commanders).toEqual([])
      expect(result.mainBoard).toHaveLength(2)
    })
  })

  it('reads the deck name from TappedOut and mtg.wtf lists', () => {
    const tappedOut = parseDeckList(FORMATS.tappedout!.join('\n'))
    expect(tappedOut.name).toBe('Challenger Deck 2021: Mono-Red Aggro')

    const wtf = parseDeckList(FORMATS['mtg-wtf']!.join('\n'))
    expect(wtf.name).toBe('Mono-Red Aggro - Challenger Decks 2021 Challenger Deck')
  })

  it('has no name when the list has none, and keeps the first name', () => {
    expect(parseDeckList(FORMATS.wizards!.join('\n')).name).toBeUndefined()
    expect(parseDeckList('Name First\nName Second\n1 Shock').name).toBe('First')
  })

  it('does not treat the name line as a sideboard marker', () => {
    const { mainBoard, sideBoard } = parseDeckList('Name My Sideboard Deck\n1 Shock')
    expect(mainBoard).toHaveLength(1)
    expect(sideBoard).toEqual([])
  })
})
