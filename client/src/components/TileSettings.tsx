import { tileCounts, type SetupKind, type SetupSettings } from '../lib/setupSettings'
import { BIG_GROUP_DRAWS, defaultPool, isBigGroup, tileSets } from '../lib/roomSize'
import { RangeField } from './FormFields'

type FieldProps = { value: SetupSettings; set: (patch: Partial<SetupSettings>) => void; kind: SetupKind; players: number; readOnly?: boolean }

/** Starting tiles. Its top end locks to what the tiles can deal everyone (18 each for 8 players, 19 for 30). */
export function HandField({ value, set, kind, players, readOnly }: FieldProps) {
  const { minHand, handMax, hand } = tileCounts(value, kind, players)
  return (
    <RangeField label={`Starting tiles ${kind === 'clock' ? '' : 'each'}`} ariaLabel="Starting tiles" testId="hand-size" shown={hand}
      min={minHand} max={handMax} value={hand} onChange={(n) => set({ handSize: n })} readOnly={readOnly}>
      <span className="flex justify-between text-xs opacity-70"><span>{minHand} · quick</span><span>{handMax} · long</span></span>
      {handMax < 30 && <span className="mt-1 block text-xs opacity-70">Up to {handMax} each, so the tiles go round {players} players.</span>}
    </RangeField>
  )
}

/** The pool. Small rooms default to every tile left of 144; big groups to about 7 DRAWs from more sets. */
export function PoolField({ value, set, kind, players, readOnly }: FieldProps) {
  const { hand, poolMax, pool } = tileCounts(value, kind, players)
  const big = isBigGroup(players)
  const sets = tileSets(players)
  const fallback = big ? `default · about ${BIG_GROUP_DRAWS} DRAWs` : 'all 144 tiles'
  return (
    <RangeField label="Pool" ariaLabel="Pool size" testId="pool-size" shown={pool}
      min={0} max={poolMax} step={2} value={pool} onChange={(n) => set({ poolSize: n })} readOnly={readOnly}>
      <span className="flex justify-between text-xs opacity-70">
        <span>0 · straight to DONE</span>
        {value.poolSize === null || pool === defaultPool(players, hand) || readOnly
          ? <span>{fallback}</span>
          : <button type="button" className="underline" onClick={() => set({ poolSize: null })}>use the {big ? 'default' : '144'}</button>}
        <span>{poolMax} · full</span>
      </span>
      <span className="mt-1 block text-xs opacity-70">
        The shared pile you DRAW from. {big
          ? `A big group plays with ${sets} tile sets of 144 mixed together (so at most ${2 * sets} Qs).`
          : 'Smaller games use fewer tiles with the same mix, never more than the 144-tile set (so at most 2 Qs).'}
      </span>
    </RangeField>
  )
}

/** Big groups: what the game sized itself to, up front, so nobody has to open More options to know. */
export function BigGroupNote({ value, kind, players }: { value: SetupSettings; kind: SetupKind; players: number }) {
  if (!isBigGroup(players)) return null
  const { hand, pool } = tileCounts(value, kind, players)
  return (
    <p className="rounded-lg bg-black/25 px-3 py-2 text-sm" data-testid="big-group">
      <b>Big group of {players}:</b> {hand} tiles each and {pool} in the pool (about {Math.max(1, Math.round(pool / players))} DRAWs).
      {' '}Change them under More options.
    </p>
  )
}
