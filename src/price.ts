/**
 * Reads a price the way people type it in any of our languages: "3,49", "3.49",
 * "1.234,50", "1,234.50", "12". The last separator counts as the decimal one
 * when one or two digits follow it. Returns cents, or null.
 */
export function parsePrice(text: string) {
  const clean = text.replace(/[^\d.,]/g, '')
  const match = /^([\d.,]*?)(?:[.,](\d{1,2}))?$/.exec(clean)
  if (!match || !/\d/.test(clean)) return null
  const whole = match[1].replace(/[.,]/g, '') || '0'
  const cents = Number(whole) * 100 + Number((match[2] ?? '').padEnd(2, '0'))
  return cents > 0 && cents <= 100_000_00 ? cents : null
}
