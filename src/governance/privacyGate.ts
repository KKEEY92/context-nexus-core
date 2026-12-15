import { parseKnowledgeGraph, GraphViewSchema, TimeSchema, type GraphView } from '../schema/graph.schema.js'
import { GatePolicySchema, type GatePolicy, type AgentEnvironment } from '../schema/scope.schema.js'
import { scopeReason } from './scopeFilter.js'
export type { GatePolicy, AgentEnvironment } from '../schema/scope.schema.js'

export const LOCAL_AGENT_POLICY: GatePolicy = Object.freeze({
  policyId: 'local-agent-full',
  environment: 'local',
  requireVerifiedEdges: false,
})
export const CLOUD_AGENT_POLICY: GatePolicy = Object.freeze({
  policyId: 'cloud-agent-strict',
  environment: 'cloud',
  requireVerifiedEdges: true,
  stripDisallowedScopes: true,
  redactSourceRefs: true,
})

export type GateReason =
  ReturnType<typeof scopeReason> | 'DROPPED_DANGLING_ENDPOINT' | 'BLOCKED_UNVERIFIED_EDGE'
export interface GateAuditEntry {
  targetType: 'node' | 'edge'
  targetId: string
  scope?: string
  action: 'ALLOW' | 'BLOCK'
  reason: GateReason
}
export interface PrivacyGateSummary {
  policyId: string
  environment: AgentEnvironment
  evaluatedAt: string
  totalNodes: number
  allowedNodes: number
  blockedNodes: number
  totalEdges: number
  allowedEdges: number
  blockedEdges: number
}
export interface PrivacyGateResult {
  filteredGraph: GraphView
  auditLog: GateAuditEntry[]
  summary: PrivacyGateSummary
}

/** Trusted local inspection only. The audit and totals describe removed data. */
export function evaluatePrivacyGate(
  inputGraph: unknown,
  inputPolicy: GatePolicy,
  evaluatedAt = new Date().toISOString(),
): PrivacyGateResult {
  const policy = GatePolicySchema.parse(inputPolicy)
  const graph = parseKnowledgeGraph(inputGraph)
  TimeSchema.parse(evaluatedAt)
  const cloud = policy.environment === 'cloud'
  const auditLog: GateAuditEntry[] = []
  const decisions = new Map(graph.scopes.map((scope) => [scope.id, scopeReason(scope, policy)] as const))
  const scopes = graph.scopes.filter((s) => decisions.get(s.id) === 'ALLOWED')
  const nodes = graph.nodes
    .filter((node) => {
      const reason = decisions.get(node.scope)
      if (!reason) throw new Error('UNRESOLVED_SCOPE')
      auditLog.push({
        targetType: 'node',
        targetId: node.id,
        scope: node.scope,
        action: reason === 'ALLOWED' ? 'ALLOW' : 'BLOCK',
        reason,
      })
      return reason === 'ALLOWED'
    })
    .map((n) => (cloud || policy.redactSourceRefs ? { ...n, sourceRef: 'redacted://policy' } : n))

  const kept = new Set(nodes.map((n) => n.id))
  const edges = graph.edges.filter((edge) => {
    let reason: GateReason = 'ALLOWED'
    if (!kept.has(edge.source) || !kept.has(edge.target)) reason = 'DROPPED_DANGLING_ENDPOINT'
    else if ((cloud || policy.requireVerifiedEdges) && !edge.verified) reason = 'BLOCKED_UNVERIFIED_EDGE'
    auditLog.push({
      targetType: 'edge',
      targetId: edge.id,
      action: reason === 'ALLOWED' ? 'ALLOW' : 'BLOCK',
      reason,
    })
    return reason === 'ALLOWED'
  })

  const restricted = cloud || scopes.length !== graph.scopes.length || edges.length !== graph.edges.length
  const filteredGraph = GraphViewSchema.parse({
    synthetic: true,
    schemaVersion: graph.schemaVersion,
    generatedAt: graph.generatedAt,
    datasetId: restricted ? 'synthetic-projection' : graph.datasetId,
    description: restricted ? 'Synthetic agent view' : graph.description,
    scopes: cloud ? scopes.map((s) => ({ ...s, label: s.id })) : scopes,
    nodes,
    edges,
  })
  return {
    filteredGraph,
    auditLog,
    summary: {
      policyId: policy.policyId,
      environment: policy.environment,
      evaluatedAt,
      totalNodes: graph.nodes.length,
      allowedNodes: nodes.length,
      blockedNodes: graph.nodes.length - nodes.length,
      totalEdges: graph.edges.length,
      allowedEdges: edges.length,
      blockedEdges: graph.edges.length - edges.length,
    },
  }
}

/** No policy override, audit details or unfiltered input in the exported object. */
export function projectForCloud(inputGraph: unknown): GraphView {
  return evaluatePrivacyGate(inputGraph, CLOUD_AGENT_POLICY).filteredGraph
}
