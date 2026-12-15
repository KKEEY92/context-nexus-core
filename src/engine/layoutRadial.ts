import type { GraphView } from '../schema/graph.schema.js'
import { ordered, type Positions } from './geometry.js'
import { resolveViewport, type LayoutOptions } from './layoutTypes.js'

export function computeRadialLayout(graph: GraphView, options: LayoutOptions = {}): Positions {
  const ids = ordered(graph.nodes).map((n) => n.id)
  const links = new Map(ids.map((id) => [id, new Set<string>()]))
  const degree = new Map(ids.map((id) => [id, 0]))
  for (const e of graph.edges) {
    links.get(e.source)?.add(e.target)
    links.get(e.target)?.add(e.source)
    for (const id of [e.source, e.target]) degree.set(id, (degree.get(id) ?? 0) + 1)
  }
  const { width, height, padX, padY } = resolveViewport(options.viewport)
  const focus = options.focusNodeId
  const center =
    focus && links.has(focus) ? focus : [...ids].sort((a, b) => degree.get(b)! - degree.get(a)!)[0]
  if (!center) return new Map()
  const near = links.get(center)!
  const positions: Positions = new Map([[center, { x: width / 2, y: height / 2 }]])
  function ring(items: string[], radius: number) {
    items.forEach((id, i) => {
      const theta = (2 * Math.PI * i) / items.length - Math.PI / 2
      positions.set(id, {
        x: width / 2 + (width / 2 - padX) * radius * Math.cos(theta),
        y: height / 2 + (height / 2 - padY) * radius * Math.sin(theta),
      })
    })
  }
  ring(
    ids.filter((id) => near.has(id)),
    0.44,
  )
  ring(
    ids.filter((id) => id !== center && !near.has(id)),
    0.88,
  )
  return positions
}
