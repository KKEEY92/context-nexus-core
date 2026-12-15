import type { GraphView } from '../schema/graph.schema.js'
import { clusterNames, ordered, type Positions } from './geometry.js'
import { resolveViewport, type LayoutOptions, type LayoutViewport } from './layoutTypes.js'

export function clusterCells(graph: GraphView, viewport?: Partial<LayoutViewport>) {
  const { width, height, padX, padY } = resolveViewport(viewport)
  const names = clusterNames(graph)
  const cols = Math.max(1, Math.ceil(Math.sqrt(names.length)))
  const w = (width - 2 * padX) / cols
  const h = (height - 2 * padY) / Math.max(1, Math.ceil(names.length / cols))
  return names.map((name, i) => ({
    name,
    w,
    h,
    x: padX + w * (i % cols),
    y: padY + h * Math.floor(i / cols),
  }))
}

export function computeClusterLayout(graph: GraphView, options: LayoutOptions = {}): Positions {
  const result: Positions = new Map()
  for (const cell of clusterCells(graph, options.viewport)) {
    const members = ordered(graph.nodes.filter((node) => node.cluster === cell.name))
    members.forEach((node, i) => {
      const angle = (2 * Math.PI * i) / members.length - Math.PI / 2
      const rx = members.length === 1 ? 0 : cell.w * 0.3
      const ry = members.length === 1 ? 0 : cell.h * 0.24
      result.set(node.id, {
        x: cell.x + cell.w / 2 + Math.cos(angle) * rx,
        y: cell.y + cell.h / 2 + Math.sin(angle) * ry,
      })
    })
  }
  return result
}
