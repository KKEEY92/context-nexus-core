import type { GraphView } from '../schema/graph.schema.js'
import type { LayoutOptions, LayoutMode } from './layoutTypes.js'
import { computeForceLayout } from './layoutForce.js'
import { computeRadialLayout } from './layoutRadial.js'
import { computeClusterLayout } from './layoutCluster.js'
import { computeTimelineLayout } from './layoutTimeline.js'
export * from './layoutTypes.js'
export { computeForceLayout, computeRadialLayout, computeClusterLayout, computeTimelineLayout }

export function computeLayout(graph: GraphView, mode: LayoutMode, options?: LayoutOptions) {
  switch (mode) {
    case 'force':
      return computeForceLayout(graph, options)
    case 'radial':
      return computeRadialLayout(graph, options)
    case 'cluster':
      return computeClusterLayout(graph, options)
    case 'timeline':
      return computeTimelineLayout(graph, options)
    default:
      throw new Error('Unsupported layout')
  }
}
