import type { GraphView } from '../schema/graph.schema.js'
import type { Point } from './layoutTypes.js'
export type { Point } from './layoutTypes.js'
export type Positions = Map<string, Point>

export function ordered<T extends { id: string }>(items: readonly T[]): T[] {
  return [...items].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
}
export function clusterNames(graph: GraphView) {
  return [...new Set(graph.nodes.map((n) => n.cluster))].sort()
}
export function timelineRange(graph: GraphView) {
  const values = graph.nodes.map((n) => Date.parse(n.timestamp))
  return values.length ? ([Math.min(...values), Math.max(...values)] as const) : ([0, 0] as const)
}
