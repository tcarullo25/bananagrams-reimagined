import { forwardRef, memo, useCallback, useEffect, useImperativeHandle, useRef } from 'react'
import { dragTilt, playPress, playSettle, playShake } from '../motion'
import { tileDepth, tileLetterSize, tileRadius } from '../tokens'

export type TileState = 'resting' | 'selected' | 'lifted'
export type TileWord = 'valid' | 'invalid' | 'theme' | null

export interface TileProps extends Omit<React.HTMLAttributes<HTMLDivElement>, 'children'> {
  letter: string
  /** Edge length in px. The letter is 58% of this, never under 20px. */
  size?: number
  state?: TileState
  /** Valid word: ink stamp bar. Invalid word: dashed brick underline. Theme word (Theme Race): double marigold bar. */
  word?: TileWord
  /** Tilt in degrees (drag direction). Only visible while lifted or selected. */
  tilt?: number
  /** Change this value to play the drop settle (e.g. the tile's cell, `${x},${y}`). */
  settleKey?: unknown
  /** Also settle when the tile first mounts (a tile that just landed from the rack). */
  settleOnMount?: boolean
  /** Change this value to play the invalid shake. */
  shakeKey?: unknown
  /** The dent left in the felt while this tile is being dragged elsewhere. */
  imprint?: boolean
  /** Face down (GO! reveal, pool). */
  faceDown?: boolean
}

/**
 * One letter piece. Presentational: it shows a state, it never decides one.
 * The root keeps its size and position; the face moves inside it, so layout never jumps.
 */
export const Tile = memo(forwardRef<HTMLDivElement, TileProps>(function Tile(
  { letter, size = 44, state = 'resting', word = null, tilt = 0, settleKey, settleOnMount, shakeKey, imprint, faceDown, className, style, ...rest },
  ref,
) {
  const face = useRef<HTMLSpanElement>(null)
  const root = useRef<HTMLDivElement>(null)
  useImperativeHandle(ref, () => root.current!)

  useReplay(settleKey, () => face.current && playSettle(face.current))
  useEffect(() => {
    if (settleOnMount && face.current) playSettle(face.current)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  useReplay(shakeKey, () => face.current && playShake(face.current, Math.max(4, size * 0.14)))
  useReplay(word === 'valid' ? 'valid' : null, () => face.current && playPress(face.current, Math.max(1.5, size * 0.05)), true)

  return (
    <div
      ref={root}
      className={['tp-tile', className].filter(Boolean).join(' ')}
      data-state={state}
      data-word={word ?? undefined}
      data-imprint={imprint ? '' : undefined}
      data-facedown={faceDown ? '' : undefined}
      style={{
        '--s': `${size}px`,
        '--d': `${tileDepth(size)}px`,
        '--r': `${tileRadius(size)}px`,
        '--fs': `${tileLetterSize(size)}px`,
        '--tilt': `${tilt}deg`,
        ...style,
      } as React.CSSProperties}
      {...rest}
    >
      <span ref={face} className="tp-tile__face">
        <span className="tp-tile__letter">{letter}</span>
        <span className="tp-tile__mark" />
      </span>
    </div>
  )
}))

/** Runs `fn` when `key` changes (not on mount, unless `onlyWhenTruthy` and it mounts truthy later). */
function useReplay(key: unknown, fn: () => void, onlyWhenTruthy = false) {
  const first = useRef(true)
  const prev = useRef(key)
  useEffect(() => {
    if (first.current) { first.current = false; prev.current = key; return }
    if (Object.is(prev.current, key)) return
    prev.current = key
    if (onlyWhenTruthy && !key) return
    fn()
  })
}

export interface TileGhostHandle {
  /** Moves the ghost's center to a viewport point. Call on every pointermove; no re-render. */
  moveTo(clientX: number, clientY: number): void
}

/**
 * The tile under your finger while dragging. Position and tilt are written straight to the DOM
 * from `moveTo`, so dragging stays at 60fps however heavy the page is. Render it once when the
 * drag starts; unmount it on drop (and play `settleKey` on the tile that lands).
 */
export const TileGhost = forwardRef<TileGhostHandle, { letter: string; size?: number; x: number; y: number }>(
  function TileGhost({ letter, size = 52, x, y }, ref) {
    const el = useRef<HTMLDivElement>(null)
    const tileEl = useRef<HTMLDivElement>(null)
    const last = useRef({ x, y, t: 0, vx: 0, raf: 0 })

    // Lift the tile a little above the finger so it isn't hidden under it.
    const place = useCallback((cx: number, cy: number) => {
      if (el.current) el.current.style.transform = `translate3d(${cx - size / 2}px, ${cy - size * 0.95}px, 0)`
    }, [size])

    useImperativeHandle(ref, () => ({
      moveTo(cx, cy) {
        const now = performance.now()
        const l = last.current
        const dt = Math.max(1, now - (l.t || now - 16))
        l.vx = l.vx * 0.6 + ((cx - l.x) / dt) * 0.4
        l.x = cx; l.y = cy; l.t = now
        place(cx, cy)
        tileEl.current?.style.setProperty('--tilt', `${dragTilt(l.vx)}deg`)
        // Ease the tilt back to level when the pointer stops.
        cancelAnimationFrame(l.raf)
        l.raf = requestAnimationFrame(function decay() {
          if (performance.now() - l.t < 60) { l.raf = requestAnimationFrame(decay); return }
          l.vx = 0
          tileEl.current?.style.setProperty('--tilt', '0deg')
        })
      },
    }), [place])

    useEffect(() => {
      place(x, y)
      const l = last.current
      return () => cancelAnimationFrame(l.raf)
      // Initial position only; later moves come through moveTo.
    }, [place]) // eslint-disable-line react-hooks/exhaustive-deps

    return (
      <div ref={el} className="tp-ghost" aria-hidden>
        <Tile ref={tileEl} letter={letter} size={size} state="lifted" />
      </div>
    )
  },
)
