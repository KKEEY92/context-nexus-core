import { describe, it, expect } from 'vitest'
import {
  evaluatePrivacyGate,
  projectForCloud,
  LOCAL_AGENT_POLICY as local,
  CLOUD_AGENT_POLICY as cloud,
  type GatePolicy,
} from '../src/governance/privacyGate.js'
import { GraphViewSchema } from '../src/schema/graph.schema.js'
import { demo, meta } from './fixture.js'

describe('Pre-inference privacy gate', () => {
  it('allows the exact local graph, including the disputed relation', () => {
    const result = evaluatePrivacyGate(demo, local, demo.generatedAt)
    expect(result.summary).toMatchObject(meta.expectedGateOutcomes.localAgent)
    expect(result.filteredGraph).toEqual(demo)
    expect(result.auditLog).toHaveLength(26)
    expect(result.auditLog.every((e) => e.action === 'ALLOW')).toBe(true)
  })

  it('blocks exactly three nodes, five incident edges and the unverified edge', () => {
    const result = evaluatePrivacyGate(demo, cloud)
    expect(result.summary).toMatchObject(meta.expectedGateOutcomes.cloudAgent)
    const blocked = result.auditLog.filter((e) => e.action === 'BLOCK')
    expect(blocked).toHaveLength(9)
    const ids = (reason: string) => blocked.filter((e) => e.reason === reason).map((e) => e.targetId)
    expect(ids('BLOCKED_BY_CLOUD_POLICY')).toEqual([
      'node-load-forecaster',
      'node-incident-drift',
      'node-demo-secret',
    ])
    expect(ids('DROPPED_DANGLING_ENDPOINT')).toEqual(['edge-06', 'edge-07', 'edge-08', 'edge-09', 'edge-11'])
    expect(ids('BLOCKED_UNVERIFIED_EDGE')).toEqual(['edge-13'])
    const view = projectForCloud(demo)
    expect(view.scopes.map((s) => s.id)).toEqual(['public', 'architecture'])
    expect(view.edges.map((e) => e.id)).toEqual([
      'edge-01',
      'edge-02',
      'edge-03',
      'edge-04',
      'edge-05',
      'edge-10',
      'edge-12',
      'edge-14',
    ])
    expect(view.edges.every((e) => e.verified)).toBe(true)
    const wire = JSON.stringify(view)
    for (const item of blocked) expect(wire).not.toContain(item.targetId)
    for (const n of demo.nodes.filter((n) => !['public', 'architecture'].includes(n.scope))) {
      for (const v of [n.label, n.sourceRef, n.summary, n.scope]) expect(wire).not.toContain(v)
    }
    expect(wire).not.toMatch(/auditLog|totalNodes|synthetic:\/\//)
    expect(view.nodes.every((n) => n.sourceRef === 'redacted://policy')).toBe(true)
  })

  it('data can restrict cloud access and cannot expand it', () => {
    const graph = structuredClone(demo)
    for (const scope of graph.scopes) scope.cloudAllowed = scope.id !== 'public'
    graph.description = graph.scopes[1]!.label = 'local-only metadata'
    const view = projectForCloud(graph)
    expect(view.nodes.map((n) => n.scope)).toEqual(Array(4).fill('architecture'))
    expect(JSON.stringify(view)).not.toContain('local-only metadata')
  })
  it('applies allowlists, denylists and redaction, with denial taking precedence', () => {
    const policy = { ...cloud, allowedScopes: ['public'], redactSourceRefs: true }
    const result = evaluatePrivacyGate(demo, policy)
    expect(result.filteredGraph.scopes.map((s) => s.id)).toEqual(['public'])
    expect(
      result.filteredGraph.nodes.every((n) => n.scope === 'public' && n.sourceRef === 'redacted://policy'),
    ).toBe(true)
    expect(result.auditLog.find((e) => e.targetId === 'node-grid-core')?.reason).toBe(
      'BLOCKED_BY_SCOPE_ALLOWLIST',
    )
    expect(evaluatePrivacyGate(demo, { ...policy, blockedScopes: ['public'] }).auditLog[0]?.reason).toBe(
      'BLOCKED_BY_SCOPE_DENYLIST',
    )
  })
  it('represents no access without adding a permission', () => {
    const { filteredGraph } = evaluatePrivacyGate(demo, {
      ...local,
      blockedScopes: demo.scopes.map((s) => s.id),
    })
    expect(GraphViewSchema.parse(filteredGraph)).toMatchObject({ scopes: [], edges: [], nodes: [] })
  })
  it('does not mutate or alias its source, and clears untrusted references', () => {
    const graph = structuredClone(demo)
    evaluatePrivacyGate(graph, cloud)
    evaluatePrivacyGate(graph, local).filteredGraph.nodes[0]!.label = 'different'
    expect(graph).toEqual(demo)
    graph.nodes[0]!.scope = 'ghost'
    expect(() => evaluatePrivacyGate(graph, cloud)).toThrow()
  })
  it.each([
    { environment: 'Cloud' },
    { requireVerifiedEdges: false },
    { stripDisallowedScopes: false },
    { redactSourceRefs: false },
    { allowScopes: ['public'] },
    { allowedScopes: 'public' },
  ])('rejects invalid cloud policy %j', (change) => {
    expect(() => evaluatePrivacyGate(demo, { ...cloud, ...change } as GatePolicy)).toThrow()
  })
})
