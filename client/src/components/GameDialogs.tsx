import { Dialog, DialogButton } from './Dialog'
import { keyHelp } from '../lib/keyboard'

/** One cancel + one confirm: the shape of every in-game confirmation. */
function ConfirmDialog({ title, confirm, onConfirm, onCancel, children }: {
  title: string
  confirm: string
  onConfirm: () => void
  onCancel: () => void
  children: React.ReactNode
}) {
  return (
    <Dialog
      title={title}
      onCancel={onCancel}
      actions={<>
        <DialogButton onClick={onCancel}>Cancel</DialogButton>
        <DialogButton primary onClick={onConfirm}>{confirm}</DialogButton>
      </>}
    >
      {children}
    </Dialog>
  )
}

/** @param oneForOne Co-op swaps 1 tile for 1 (the total stays fixed); everywhere else it's 1 for 3. */
export function SwapDialog({ letter, oneForOne = false, onSwap, onCancel }: {
  letter: string; oneForOne?: boolean; onSwap: () => void; onCancel: () => void
}) {
  return (
    <ConfirmDialog title={`Swap ${letter}?`} confirm={oneForOne ? 'Swap for 1' : 'Swap for 3'} onConfirm={onSwap} onCancel={onCancel}>
      It goes back in the pool and you get {oneForOne ? 'a random tile' : '3 random tiles'}.
    </ConfirmDialog>
  )
}

export function ReturnAllDialog({ onReturnAll, onCancel }: { onReturnAll: () => void; onCancel: () => void }) {
  return (
    <ConfirmDialog title="Return all tiles?" confirm="Return all" onConfirm={onReturnAll} onCancel={onCancel}>
      Every tile on your grid goes back to your rack.
    </ConfirmDialog>
  )
}

/** Quitting mid-round gives up the game, so it asks first. */
export function QuitDialog({ onePlayer, onQuit, onCancel }: { onePlayer: boolean; onQuit: () => void; onCancel: () => void }) {
  return (
    <ConfirmDialog title="Leave this game?" confirm="Leave" onConfirm={onQuit} onCancel={onCancel}>
      {onePlayer ? 'Your grid and time are lost.' : 'You give up this round; everyone else plays on.'}
    </ConfirmDialog>
  )
}

/** The TV stopping the round in progress. */
export function EndRoundDialog({ onConfirm, onCancel }: { onConfirm: () => void; onCancel: () => void }) {
  return (
    <ConfirmDialog title="End this round?" confirm="End round" onConfirm={onConfirm} onCancel={onCancel}>
      Nobody wins it and no points are scored. Everyone stays in the room, and the VIP can start the next round.
    </ConfirmDialog>
  )
}

/** The TV starting over: its room closes for everyone, CPUs and all. */
export function NewRoomDialog({ onConfirm, onCancel }: { onConfirm: () => void; onCancel: () => void }) {
  return (
    <ConfirmDialog title="Start a new room?" confirm="New room" onConfirm={onConfirm} onCancel={onCancel}>
      This room closes for everyone in it, and any game in progress ends. Phones join the new room with its code.
    </ConfirmDialog>
  )
}

/** The VIP removing someone, from the lobby or (by tapping their card) mid-round. */
export function RemovePlayerDialog({ name, isBot, midRound, onRemove, onCancel }: {
  name: string; isBot: boolean; midRound: boolean; onRemove: () => void; onCancel: () => void
}) {
  const tiles = midRound ? (isBot ? 'Its tiles go back in the pool. ' : 'Their tiles go back in the pool. ') : ''
  const after = isBot ? 'The CPU leaves the room.' : 'They leave the room, but can join again with the code.'
  return (
    <ConfirmDialog title={`Remove ${name}?`} confirm="Remove" onConfirm={onRemove} onCancel={onCancel}>
      {tiles}{after}
    </ConfirmDialog>
  )
}

export function KeyHelpDialog({ oneForOne = false, onClose }: { oneForOne?: boolean; onClose: () => void }) {
  return (
    <Dialog
      title="Keyboard shortcuts"
      onCancel={onClose}
      actions={<DialogButton primary onClick={onClose}>Got it</DialogButton>}
    >
      <table className="w-full text-sm" data-testid="key-help">
        <tbody>
          {keyHelp(oneForOne).map(([k, what]) => (
            <tr key={k} className="border-t border-current/15">
              <td className="whitespace-nowrap py-1.5 pr-3 font-bold">{k}</td>
              <td className="py-1.5 opacity-80">{what}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Dialog>
  )
}
