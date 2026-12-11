/**
 * Tile Party design system. Presentational only: no game logic, no SignalR, no app state.
 * Spec: DESIGN-SYSTEM.md. Preview: /styleguide. Adoption guide: MIGRATION.md.
 */
import './design.css'
import { installSpringVars } from './motion'

installSpringVars()

export * from './tokens'
export * from './motion'
export { sound, type SoundName } from './sound'
export { music } from './music'
export { haptics, type HapticName } from './haptics'

export { Tile, TileGhost, type TileProps, type TileState, type TileWord, type TileGhostHandle } from './primitives/Tile'
export { TableSurface, DotGrid, TileGrid, type GridCell, type GridTile } from './primitives/Table'
export { Rack, TrayButton } from './primitives/Rack'
export { ActionToken, type ActionTokenProps, type ActionVariant, type ActionState, type ActionDrop } from './primitives/ActionToken'
export { PlayerPanel, type PlayerPanelProps, type PanelStatus } from './primitives/PlayerPanel'
export { PlayerMarker } from './primitives/PlayerMarker'
export { Toast, type ToastTone } from './primitives/Toast'
export { LobbyCode } from './primitives/LobbyCode'
export { Icon, type IconName } from './primitives/Icon'
export { Button, Sheet, type ButtonVariant } from './primitives/Button'
