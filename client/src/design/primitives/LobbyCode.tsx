import { Tile } from './Tile'

/**
 * The TV lobby's room code, set in giant tiles (the tiles are the hero), with how to join
 * underneath and a QR slot beside it. `qr` is any node; the feature code renders the real QR.
 */
export function LobbyCode({ code, joinUrl, qr, tileSize = 220 }: {
  code: string
  joinUrl: string
  qr?: React.ReactNode
  tileSize?: number
}) {
  const letters = code.toUpperCase().split('')
  return (
    <div className="tp-lobbycode">
      <div>
        <div className="tp-lobbycode__tiles" role="img" aria-label={`Room code ${letters.join(' ')}`}>
          {letters.map((c, i) => (
            <Tile key={i} letter={c} size={tileSize} style={{ rotate: `${[-2, 1.5, -1, 2.5][i % 4]}deg` }} />
          ))}
        </div>
        <div className="tp-lobbycode__how">
          On your phone, go to <b>{joinUrl}</b><br />and enter this code.
        </div>
      </div>
      {qr && (
        <div className="tp-lobbycode__qr">
          <div className="tp-lobbycode__card">{qr}</div>
          or scan this
        </div>
      )}
    </div>
  )
}
