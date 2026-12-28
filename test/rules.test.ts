import { describe, expect, it } from 'vitest'
import { addDays, addMonths, isDay, isLocalTime, localTime, nextDue, today } from '../shared/dates'
import { heir, nextAssignee, partyStatus, settleUp, splitEvenly } from '../shared/rules'

describe('turns', () => {
  const rotation = ['ana', 'ben', 'clara']

  it('passes on after your own turn, and wraps around', () => {
    expect(nextAssignee(rotation, 'ana', 'ana')).toBe('ben')
    expect(nextAssignee(rotation, 'clara', 'clara')).toBe('ana')
  })
  it('stays with the person who was covered for', () => {
    expect(nextAssignee(rotation, 'ben', 'ana')).toBe('ben')
  })
  it('works for one fixed person, nobody, and someone outside the rotation', () => {
    expect(nextAssignee(['ana'], 'ana', 'ana')).toBe('ana')
    expect(nextAssignee([], null, 'ana')).toBe(null)
    expect(nextAssignee(rotation, null, 'ana')).toBe('ben')
    expect(nextAssignee(rotation, null, 'dora')).toBe('ana')
  })
  it('hands the turn on when someone moves out', () => {
    expect(heir(rotation, 'ben')).toBe('clara')
    expect(heir(rotation, 'clara')).toBe('ana')
    expect(heir(['ana'], 'ana')).toBe(null)
  })
})

describe('dates', () => {
  it('moves to the next date after today, also when late', () => {
    expect(nextDue('2027-01-02', 1, 'week', '2027-01-02')).toBe('2027-01-09')
    expect(nextDue('2027-01-02', 1, 'week', '2027-01-20')).toBe('2027-01-23')
    expect(nextDue('2027-01-02', 2, 'week', '2027-01-09')).toBe('2027-01-16')
    expect(nextDue('2027-01-02', 3, 'day', '2027-01-05')).toBe('2027-01-08')
    expect(nextDue('2027-02-01', 1, 'week', '2027-01-20')).toBe('2027-02-01')
  })
  it('keeps the 31st through short months', () => {
    expect(addMonths('2027-01-31', 1)).toBe('2027-02-28')
    expect(nextDue('2027-01-31', 1, 'month', '2027-02-28')).toBe('2027-03-31')
  })
  it('does not lose a day when the clocks change', () => {
    expect(addDays('2027-03-27', 1)).toBe('2027-03-28')
    expect(addDays('2027-03-28', 1)).toBe('2027-03-29')
  })
  it('uses the clock of the house', () => {
    const late = new Date('2027-01-01T23:30:00Z')
    expect(today('Europe/Berlin', late)).toBe('2027-01-02')
    expect(today('America/Sao_Paulo', late)).toBe('2027-01-01')
    expect(localTime('Europe/Berlin', late)).toBe('2027-01-02T00:30')
  })
  it('refuses dates that do not exist', () => {
    expect(isDay('2027-02-30')).toBe(false)
    expect(isDay('2027-02-28')).toBe(true)
    expect(isLocalTime('2027-02-28T24:00')).toBe(false)
  })
})

describe('money', () => {
  it('never loses a cent', () => {
    for (const total of [1, 2, 100, 1000, 1999, 12345]) {
      for (const people of [1, 2, 3, 7]) {
        const shares = splitEvenly(total, Array.from({ length: people }, (_, i) => String(i)))
        expect(shares.reduce((sum, share) => sum + share.cents, 0)).toBe(total)
      }
    }
    expect(splitEvenly(1000, ['a', 'b', 'c']).map((s) => s.cents)).toEqual([334, 333, 333])
  })
  it('suggests few transfers that bring everyone to zero', () => {
    const balances = [{ id: 'a', balance: 900 }, { id: 'b', balance: -600 }, { id: 'c', balance: -300 }]
    expect(settleUp(balances)).toEqual([{ from: 'b', to: 'a', cents: 600 }, { from: 'c', to: 'a', cents: 300 }])
    expect(settleUp([{ id: 'a', balance: 0 }])).toEqual([])
  })
})

describe('parties', () => {
  const yes = (member_id: string) => ({ member_id, approve: true })
  const no = (member_id: string) => ({ member_id, approve: false })
  it('needs everyone when the house says so', () => {
    expect(partyStatus('everyone', ['b', 'c'], [yes('b')])).toBe('pending')
    expect(partyStatus('everyone', ['b', 'c'], [yes('b'), yes('c')])).toBe('approved')
    expect(partyStatus('everyone', ['b', 'c'], [yes('b'), no('c')])).toBe('rejected')
  })
  it('needs more than half with the majority rule', () => {
    expect(partyStatus('majority', ['b', 'c', 'd'], [yes('b')])).toBe('pending')
    expect(partyStatus('majority', ['b', 'c', 'd'], [yes('b'), yes('c')])).toBe('approved')
    expect(partyStatus('majority', ['b', 'c'], [yes('b'), no('c')])).toBe('rejected')
  })
  it('ignores votes of people who moved out, and lets a lone resident party', () => {
    expect(partyStatus('everyone', ['b'], [yes('b'), no('gone')])).toBe('approved')
    expect(partyStatus('everyone', [], [])).toBe('approved')
    expect(partyStatus('majority', [], [])).toBe('approved')
  })
})
