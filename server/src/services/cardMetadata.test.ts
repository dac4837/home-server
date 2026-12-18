import { describe, expect, it } from 'vitest'
import { withCustomArt } from './cardMetadata.ts'

describe('withCustomArt', () => {
  const custom = { Forest: 'pretty-forest', 'Delver of Secrets // Insectile Aberration': 'dfc' }

  it('swaps in the preferred printing and keeps tokens', () => {
    const forest = { name: 'Forest', front: '/magic/default', tokens: [{ name: 'T', front: 't' }] }
    expect(withCustomArt(forest, custom)).toEqual({
      name: 'Forest',
      front: '/magic/pretty-forest?name=forest',
      tokens: [{ name: 'T', front: 't' }]
    })
  })

  it('swaps both faces of double-faced cards', () => {
    const delver = {
      name: 'Delver of Secrets // Insectile Aberration',
      front: '/magic/a',
      back: '/magic/a/back'
    }
    expect(withCustomArt(delver, custom)).toMatchObject({
      front: '/magic/dfc?name=delver-of-secrets',
      back: '/magic/dfc/back?name=insectile-aberration'
    })
  })

  it('leaves other cards alone', () => {
    const shock = { name: 'Shock', front: '/magic/shock' }
    expect(withCustomArt(shock, custom)).toBe(shock)
  })
})
