import { describe, it, expect } from 'vitest'
import {
  LAYOUTS,
  computeLayout,
  computeTimelineLayout,
  computeClusterLayout,
  computeRadialLayout,
  computeForceLayout,
  DEFAULT_VIEWPORT,
  resolveViewport,
} from '../src/engine/index.js'
import { projectForCloud } from '../src/governance/privacyGate.js'
import { demo } from './fixture.js'

describe.each(LAYOUTS)('%s layout', (mode) => {
  it('is invariant to reversed node and edge order', () => {
    const reversed = { ...demo, nodes: demo.nodes.toReversed(), edges: demo.edges.toReversed() }
    expect([...computeLayout(reversed, mode)]).toStrictEqual([...computeLayout(demo, mode)])
  })
  it('fits a regular, narrow or tiny viewport including the resolved padding', () => {
    for (const viewport of [DEFAULT_VIEWPORT, { width: 320, height: 500 }, { width: 10, height: 5 }]) {
      const { width, height, padX, padY } = resolveViewport(viewport)
      const points = computeLayout(demo, mode, { viewport })
      expect(points.size).toBe(demo.nodes.length)
      for (const { x, y } of points.values()) {
        expect(x).toBeGreaterThanOrEqual(padX - 1e-6)
        expect(x).toBeLessThanOrEqual(width - padX + 1e-6)
        expect(y).toBeGreaterThanOrEqual(padY - 1e-6)
        expect(y).toBeLessThanOrEqual(height - padY + 1e-6)
      }
    }
  })
  it('handles empty and centered singletons', () => {
    const empty = { ...demo, nodes: [], edges: [] }
    expect(computeLayout(empty, mode).size).toBe(0)
    expect([...computeLayout({ ...empty, nodes: [demo.nodes[0]!] }, mode).values()]).toEqual([
      { x: 450, y: 260 },
    ])
  })
  it('contains exactly the allowed nodes after projection', () => {
    const graph = projectForCloud(demo)
    expect(new Set(computeLayout(graph, mode).keys())).toEqual(new Set(graph.nodes.map((n) => n.id)))
  })
})

it('preserves chronological order and domain lanes', () => {
  const points = computeTimelineLayout(demo)
  let x = -Infinity
  const lanes = new Map<string, number>()
  for (const node of demo.nodes.toSorted((a, b) => Date.parse(a.timestamp) - Date.parse(b.timestamp))) {
    const p = points.get(node.id)!
    expect(p.x).toBeGreaterThan(x)
    x = p.x
    if (lanes.has(node.cluster)) expect(p.y).toBe(lanes.get(node.cluster))
    lanes.set(node.cluster, p.y)
  }
  expect(new Set(lanes.values()).size).toEqual(4)
})

it('uses normalized one-hop radii and a stable highest-degree fallback', () => {
  const points = computeRadialLayout(demo, { focusNodeId: 'node-grid-core' })
  const size = (id: string) => {
    const p = points.get(id)!
    return Math.hypot((p.x - 450) / 362, (p.y - 260) / 186)
  }
  expect(size('node-grid-core')).toBe(0)
  expect(size('node-edge-sensor')).toBeCloseTo(0.44, 8)
  expect(size('node-release-v1')).toBeCloseTo(0.88, 8)
  expect(computeRadialLayout(demo).get('node-edge-sensor')).toEqual({ x: 450, y: 260 })
})
it('keeps clusters compact and separates force nodes', () => {
  const force = computeForceLayout(demo)
  const clusters = computeClusterLayout(demo)
  const intra: number[] = [],
    inter: number[] = []
  for (const a of demo.nodes)
    for (const b of demo.nodes) {
      if (a.id >= b.id) continue
      const dist = (coords: typeof force) =>
        Math.hypot(coords.get(a.id)!.x - coords.get(b.id)!.x, coords.get(a.id)!.y - coords.get(b.id)!.y)
      expect(dist(force)).toBeGreaterThan(20)
      const group = a.cluster === b.cluster ? intra : inter
      group.push(dist(clusters))
    }
  const mean = (values: number[]) => values.reduce((a, b) => a + b, 0) / values.length
  expect(mean(intra)).toBeLessThan(mean(inter))
})
it('rejects invalid limits instead of entering an unbounded simulation', () => {
  expect(() => computeForceLayout(demo, { iterations: Infinity })).toThrow()
  expect(() => computeForceLayout(demo, { viewport: { width: NaN } })).toThrow()
})
