import type { GraphView } from '../schema/graph.schema.js'
import { ordered, timelineRange, clusterNames, type Positions } from './geometry.js'
import { resolveViewport, type LayoutOptions, type LayoutViewport } from './layoutTypes.js'

export function timeX(t: number, min: number, max: number, { width, padX }: LayoutViewport) {
  return max === min ? width / 2 : padX + ((t - min) / (max - min)) * (width - 2 * padX)
}
export function computeTimelineLayout(graph: GraphView, options: LayoutOptions = {}): Positions {
  const [min, max] = timelineRange(graph)
  const lanes = clusterNames(graph)
  const view = resolveViewport(options.viewport)
  const { height, padY } = view
  const positions: Positions = new Map()
  for (const node of ordered(graph.nodes)) {
    const x = timeX(Date.parse(node.timestamp), min, max, view)
    const y =
      lanes.length === 1
        ? height / 2
        : padY + (lanes.indexOf(node.cluster) * (height - 2 * padY)) / (lanes.length - 1)
    positions.set(node.id, { x, y })
  }
  return positions
}
