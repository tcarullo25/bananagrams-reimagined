import { Icon, type IconName } from '../design'

/**
 * Zoom in / zoom out / fit buttons in the grid's corner: pinch and double-tap are hard for some players,
 * and a mouse without a wheel can't zoom at all. Pointer-downs stop here so they never pan the grid.
 */
export function ZoomControls({ onZoom, onFit }: { onZoom: (factor: number) => void; onFit: () => void }) {
  return (
    <div className="absolute right-2 bottom-2 z-20 flex gap-1.5" onPointerDown={(e) => e.stopPropagation()}>
      <ZoomButton icon="zoomIn" label="Zoom in" onClick={() => onZoom(1.25)} />
      <ZoomButton icon="zoomOut" label="Zoom out" onClick={() => onZoom(0.8)} />
      <ZoomButton icon="fit" label="Fit grid to screen" onClick={onFit} />
    </div>
  )
}

function ZoomButton({ icon, label, onClick }: { icon: IconName; label: string; onClick: () => void }) {
  return (
    <button type="button" aria-label={label} title={label} onClick={onClick}
      className="flex h-11 w-11 items-center justify-center rounded-full bg-black/35 text-tile active:bg-black/55">
      <Icon name={icon} size={22} />
    </button>
  )
}
