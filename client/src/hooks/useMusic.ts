import { useEffect, useState } from 'react'
import { music } from '../design'

/** Plays the background music while `active` (if the player turned it on). */
export function useMusic(active: boolean) {
  useEffect(() => (active ? music.want() : undefined), [active])
}

/** The music on/off switch, kept in step across screens. */
export function useMusicToggle(): [boolean, (on: boolean) => void] {
  const [on, setOn] = useState(music.enabled())
  useEffect(() => music.subscribe(setOn), [])
  return [on, music.setEnabled]
}
