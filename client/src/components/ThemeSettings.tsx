import { useEffect, useState } from 'react'
import { SURPRISE_THEME, type ThemeSummaryDto } from '../lib/contracts'
import type { SetupSettings } from '../lib/setupSettings'
import { loadThemes } from '../lib/theme'
import { Choices, RangeField } from './FormFields'
import { THEME_MARK } from './Theme'

/**
 * Theme Race setup, the main choices: which theme (or Surprise: a new one every round) and how many
 * theme words a grid needs. When they're needed (finish only, or every DRAW too) sits in More options.
 */
export function ThemeSettings({ value, onChange, readOnly }: {
  value: SetupSettings
  onChange: (patch: Partial<SetupSettings>) => void
  readOnly?: boolean
}) {
  const themes = useThemes()
  const picked = themes?.find((t) => t.id === value.theme)
  const field = { readOnly }
  return (
    <>
      {themes === null ? (
        <p className="text-sm opacity-70" data-testid="themes-loading">Loading themes…</p>
      ) : (
        <Choices legend="Theme" cols={2} {...field}
          options={[...themes.map((t) => ({ value: t.id, label: t.name })), { value: SURPRISE_THEME, label: '🎲 Surprise me' }]}
          picked={value.theme ?? ''} onPick={(theme) => onChange({ theme })}
          note={<span data-testid="theme-note">
            {picked ? <>{picked.blurb} <span className="whitespace-nowrap">{THEME_MARK} {picked.examples.join(', ')}…</span></>
              : 'A different theme every round, revealed at GO!'}
          </span>} />
      )}
      <RangeField label="Theme words needed" ariaLabel="Theme words needed" testId="theme-words" shown={value.themeWords}
        min={1} max={5} value={value.themeWords} onChange={(themeWords) => onChange({ themeWords })} {...field}>
        <span className="block text-xs opacity-70">
          Different words on theme your grid must hold to {value.themeGate === 'DrawAndDone' ? 'DRAW and finish' : 'finish'}. Plurals count.
        </span>
      </RangeField>
    </>
  )
}

/** More options: when the theme words are needed. */
export function ThemeGateField({ value, onChange, readOnly }: {
  value: SetupSettings
  onChange: (patch: Partial<SetupSettings>) => void
  readOnly?: boolean
}) {
  return (
    <Choices legend="Theme words needed for" cols={2} readOnly={readOnly}
      options={[{ value: 'Done' as const, label: 'DONE only' }, { value: 'DrawAndDone' as const, label: 'DRAW and DONE' }]}
      picked={value.themeGate} onPick={(themeGate) => onChange({ themeGate })}
      note={value.themeGate === 'DrawAndDone' ? 'Tougher: no DRAW until your grid is on theme.' : 'Build freely; be on theme by the end.'} />
  )
}

/** The theme list (null while loading; empty if it couldn't load). */
function useThemes() {
  const [themes, setThemes] = useState<ThemeSummaryDto[] | null>(null)
  useEffect(() => {
    let live = true
    loadThemes().then((t) => live && setThemes(t), () => live && setThemes([]))
    return () => { live = false }
  }, [])
  return themes
}
