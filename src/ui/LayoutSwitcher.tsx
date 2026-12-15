import { Orbit, Waypoints, LayoutGrid, ChartGantt } from 'lucide-react'
import { LAYOUTS, type LayoutMode } from '../engine/index.js'
const options = { force: Waypoints, radial: Orbit, cluster: LayoutGrid, timeline: ChartGantt }
export function LayoutSwitcher({
  layout,
  onChange,
}: {
  layout: LayoutMode
  onChange: (mode: LayoutMode) => void
}) {
  return (
    <div className="segments layouts" role="group" aria-label="Graph layout">
      {LAYOUTS.map((mode) => {
        const Icon = options[mode]
        return (
          <button key={mode} aria-pressed={mode === layout} onClick={() => onChange(mode)}>
            <Icon size={16} />
            {mode[0]!.toUpperCase() + mode.slice(1)}
          </button>
        )
      })}
    </div>
  )
}
