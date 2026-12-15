import type { GraphView } from '../schema/graph.schema.js'
import { ordered, type Point, type Positions } from './geometry.js'

import { resolveViewport, type LayoutOptions } from './layoutTypes.js'
type Vertex = Point & { id: string; dx: number; dy: number }
const clamp = (n: number, bound: number) => Math.max(-bound, Math.min(n, bound))

// Select a stable orientation with fewer edge crossings and legible node labels.
function penalty(points: Vertex[], edges: [Vertex, Vertex][]) {
  let score = 0
  const side = (a: Point, b: Point, c: Point) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)
  for (const a of points)
    for (const b of points) {
      if (a.id >= b.id) continue
      const d = Math.max(Math.abs(a.x - b.x) / 163, Math.abs(a.y - b.y) / 105)
      score += 600 * Math.max(0, 1 - d) + 1 / Math.max(0.01, d)
    }
  if (edges.length > 200) return score
  for (const [a, b] of edges) {
    for (const [c, d] of edges) {
      if (side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0) score += 24
    }
    const length = Math.hypot(b.x - a.x, b.y - a.y)
    for (const c of points) {
      if (c === a || c === b) continue
      const u = ((c.x - a.x) * (b.x - a.x) + (c.y - a.y) * (b.y - a.y)) / (length * length || 1)
      if (u > 0 && u < 1 && Math.abs(side(a, b, c)) < 46 * length) score += 40
    }
  }
  return score
}

/** Deterministic fixed-step spring system, with a circular seed and gradual cooling. */
export function computeForceLayout(graph: GraphView, options: LayoutOptions = {}): Positions {
  const { width, height, padX, padY } = resolveViewport(options.viewport)
  const iterations = options.iterations ?? 140
  if (!Number.isSafeInteger(iterations) || iterations < 1 || iterations > 1000)
    throw new RangeError('Invalid iterations')
  const nodes = ordered(graph.nodes)
  if (nodes.length <= 1) return new Map(nodes.map((n) => [n.id, { x: width / 2, y: height / 2 }]))
  const links = ordered(graph.edges)
  let best = Infinity
  let result: Positions = new Map()
  const trials = nodes.length <= 20 ? 32 : 1
  for (let trial = 0; trial < trials; ++trial) {
    const vertices = nodes.map(({ id }, i) => {
      const a = (i * Math.PI * 2) / nodes.length + trial * 0.49 + Math.sin((trial + 1) * i * 7) * 1.7
      return { id, x: Math.cos(a) * 280, y: Math.sin(a) * 210, dx: 0, dy: 0 }
    })
    const byId = new Map(vertices.map((v) => [v.id, v]))
    const pairs = links.map((e) => [byId.get(e.source)!, byId.get(e.target)!] as [Vertex, Vertex])
    function move(a: Vertex, b: Vertex, spring: boolean) {
      const x = a.x - b.x,
        y = a.y - b.y
      const d = Math.max(Math.hypot(x, y), 1)
      const k = (spring ? (180 - d) * 0.085 : 150000 / (d * d)) / d
      a.dx += k * x
      a.dy += k * y
      b.dx -= k * x
      b.dy -= k * y
    }
    for (let tick = 0; tick < iterations; tick++) {
      for (const v of vertices) {
        v.dx = -v.x * 0.012
        v.dy = -v.y * 0.021
      }
      vertices.forEach((a, i) => {
        for (let j = i + 1; j < vertices.length; j++) move(a, vertices[j]!, false)
      })
      for (const [a, b] of pairs) move(a, b, true)
      const heat = 1 - tick / (iterations + 10)
      for (const v of vertices) {
        v.x += clamp(v.dx, 20) * heat
        v.y += clamp(v.dy, 20) * heat
      }
    }
    const xs = vertices.map((v) => v.x),
      ys = vertices.map((v) => v.y)
    const xMin = Math.min(...xs),
      yMin = Math.min(...ys)
    const w = Math.max(...xs) - xMin,
      h = Math.max(...ys) - yMin
    for (const v of vertices) {
      v.x = w < 1 ? 500 : 92 + ((v.x - xMin) * 816) / w
      v.y = h < 1 ? 285 : 65 + ((v.y - yMin) * 440) / h
    }
    const cost = penalty(vertices, pairs)
    if (cost < best) {
      best = cost
      result = new Map(vertices.map(({ id, x, y }) => [id, { x, y }]))
    }
  }
  for (const point of result.values()) {
    point.x = padX + ((point.x - 92) / 816) * (width - 2 * padX)
    point.y = padY + ((point.y - 65) / 440) * (height - 2 * padY)
  }
  return result
}
