import { describe, it, expect } from 'vitest'
import { parseKnowledgeGraph, RELATION_TYPES, type KnowledgeGraph } from '../src/schema/graph.schema.js'
import { parseDemoManifest } from '../src/schema/manifest.schema.js'
import { demo, meta } from './fixture.js'

describe('Helios v1', () => {
  it('covers four scopes, four balanced clusters and all relations', () => {
    expect(demo.scopes.map((s) => demo.nodes.filter((n) => n.scope === s.id).length)).toEqual([5, 4, 2, 1])
    expect(
      [...new Set(demo.nodes.map((n) => n.cluster))].map(
        (id) => demo.nodes.filter((n) => n.cluster === id).length,
      ),
    ).toEqual([3, 3, 3, 3])
    expect(new Set(demo.edges.map((e) => e.relation))).toEqual(new Set(RELATION_TYPES))
    expect(demo.edges.find((e) => e.id === 'edge-02')).toMatchObject({
      source: 'node-edge-sensor',
      target: 'node-legacy-telemetry',
      relation: 'supersedes',
    })
  })

  const cases: [string, (g: KnowledgeGraph) => void][] = [
    ['duplicate node', (g) => g.nodes.push(g.nodes[0]!)],
    ['duplicate edge', (g) => g.edges.push(g.edges[0]!)],
    ['duplicate scope', (g) => g.scopes.push(g.scopes[0]!)],
    [
      'unknown scope',
      (g) => {
        g.nodes[0]!.scope = 'other'
      },
    ],
    [
      'missing source',
      (g) => {
        g.edges[0]!.source = 'missing'
      },
    ],
    [
      'missing target',
      (g) => {
        g.edges[0]!.target = 'missing'
      },
    ],
    [
      'self loop',
      (g) => {
        g.edges[0]!.source = g.edges[0]!.target
      },
    ],
    [
      'non-synthetic',
      (g) => {
        Object.assign(g, { synthetic: false })
      },
    ],
    [
      'future node',
      (g) => {
        g.nodes[0]!.timestamp = '2099-01-01T00:00:00Z'
      },
    ],
    [
      'impossible date',
      (g) => {
        g.nodes[0]!.timestamp = '2026-02-31T12:00:00Z'
      },
    ],
    [
      'premature edge',
      (g) => {
        g.edges[0]!.timestamp = '2026-01-01T00:00:00Z'
      },
    ],
    [
      'out-of-range confidence',
      (g) => {
        g.nodes[0]!.confidence = 1.01
      },
    ],
    [
      'unknown field',
      (g) => {
        Object.assign(g.nodes[0]!, { hidden: 'unexpected' })
      },
    ],
    [
      'unavailable schema',
      (g) => {
        Object.assign(g, { schemaVersion: '2.0.0' })
      },
    ],
    [
      'unsupported relation',
      (g) => {
        Object.assign(g.edges[0]!, { relation: 'same_as' })
      },
    ],
    [
      'non-synthetic source',
      (g) => {
        g.nodes[0]!.sourceRef = 'https://example.org/fixture'
      },
    ],
    [
      'relative source',
      (g) => {
        g.nodes[0]!.sourceRef = 'synthetic://test/../file'
      },
    ],
  ]
  it.each(cases)('rejects %s', (_, mutate) => {
    const g = structuredClone(demo)
    mutate(g)
    expect(() => parseKnowledgeGraph(g)).toThrow()
  })
  it.each([
    { path: '../demo/graph.json' },
    { path: 'C:/temp/file.json' },
    { sha256: 'A'.repeat(64) },
    { hashMode: 'auto' },
    { counts: { scopes: 4, nodes: 13, edges: 14 } },
  ])('rejects manifest override %j', (change) => {
    expect(() => parseDemoManifest({ ...meta, artifact: { ...meta.artifact, ...change } })).toThrow()
  })
})
