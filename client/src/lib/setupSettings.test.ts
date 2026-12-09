import { describe, expect, it } from 'vitest'
import { DEFAULT_THEME, defaultSetup, fromRoomSettings, gameKind, themedSetup, toRoomSettings, withGameKind } from './setupSettings'

describe('Theme Race setup', () => {
  it('starts on the default theme, asking for 3 words to finish', () => {
    const s = themedSetup('cpu')
    expect(gameKind(s)).toBe('theme')
    expect(toRoomSettings(s, 'cpu', 1)).toMatchObject({ theme: DEFAULT_THEME, themeWords: 3, themeGate: 'Done', cpuOpponents: 1 })
  })

  it('is not a theme race by default', () => {
    expect(gameKind(defaultSetup('online'))).toBe('race')
    expect(toRoomSettings(defaultSetup('online'), 'online', 2).theme).toBeNull()
  })

  it('switches between race, theme and co-op, keeping the picked theme while on', () => {
    const themed = { ...themedSetup('online'), theme: 'spooky' }
    expect(withGameKind(themed, 'theme').theme).toBe('spooky')
    const coop = withGameKind(themed, 'coop')
    expect(gameKind(coop)).toBe('coop')
    expect(coop.theme).toBeNull()
    expect(gameKind(withGameKind(coop, 'race'))).toBe('race')
    expect(withGameKind(coop, 'theme').theme).toBe(DEFAULT_THEME)
  })

  it('round-trips through the room settings', () => {
    const s = { ...themedSetup('online'), theme: 'surprise', themeWords: 5, themeGate: 'DrawAndDone' as const }
    expect(fromRoomSettings(toRoomSettings(s, 'online', 3))).toMatchObject({ theme: 'surprise', themeWords: 5, themeGate: 'DrawAndDone' })
  })
})
