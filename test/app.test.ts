import { describe, expect, it } from 'vitest'
import { BINS, PLACES, PRODUCTS } from '../shared/types'
import bn from '../src/i18n/bn'
import de from '../src/i18n/de'
import en, { type MessageKey } from '../src/i18n/en'
import es from '../src/i18n/es'
import kn from '../src/i18n/kn'
import pt from '../src/i18n/pt'
import { parsePrice } from '../src/price'

describe('prices', () => {
  it('understands how people type them', () => {
    const cases: [string, number | null][] = [
      ['3,49', 349], ['3.49', 349], ['3,5', 350], ['12', 1200], ['€ 7', 700], ['1.234,50', 123450], ['1,234.50', 123450],
      ['1.234', 123400], ['0,99', 99], [',99', 99], ['', null], ['abc', null], ['0', null], ['0,00', null],
      ['১২.৫০', 1250], ['১,২৩৪.৫০€', 123450], ['€ ೯.೯೯', 999],
    ]
    for (const [text, cents] of cases) expect([text, parsePrice(text)]).toEqual([text, cents])
  })
})

describe('languages', () => {
  const words = (message: unknown) => JSON.stringify(message).match(/\{\w+\}/g)?.sort() ?? []
  it.each(Object.entries({ pt, de, es, kn, bn }))('%s fills in the same words as English', (_, messages) => {
    for (const key of Object.keys(en) as MessageKey[]) expect([key, words(messages[key])]).toEqual([key, words(en[key])])
  })
  it('has a name for every preset', () => {
    for (const preset of [...PLACES, ...BINS, ...PRODUCTS]) expect(en).toHaveProperty([preset])
  })
})
