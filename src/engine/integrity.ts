import { parseDemoManifest, type DemoManifest } from '../schema/manifest.schema.js'
import { parseKnowledgeGraph, type KnowledgeGraph } from '../schema/graph.schema.js'
import { CLOUD_AGENT_POLICY, LOCAL_AGENT_POLICY, evaluatePrivacyGate } from '../governance/privacyGate.js'

export const MAX_BYTES = 1024 * 1024
export type DemoIntegrityErrorCode =
  | 'MANIFEST_MISSING'
  | 'ARTIFACT_MISSING'
  | 'PATH_TRAVERSAL'
  | 'SYNTHETIC_FLAG_REQUIRED'
  | 'METADATA_MISMATCH'
  | 'COUNT_MISMATCH'
  | 'HASH_MISMATCH'
  | 'GATE_OUTCOME_MISMATCH'
  | 'INVALID_MANIFEST'
  | 'INVALID_GRAPH'
  | 'SIZE_LIMIT'
  | 'INVALID_JSON'

export class DemoIntegrityError extends Error {
  readonly code: DemoIntegrityErrorCode
  readonly details?: Record<string, unknown>
  constructor(code: DemoIntegrityErrorCode, message: string, details?: Record<string, unknown>) {
    super('[' + code + '] ' + message)
    this.name = 'DemoIntegrityError'
    this.code = code
    if (details) this.details = details
  }
}

export async function sha256(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', Uint8Array.from(bytes))
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('')
}

export function decodeJson(bytes: Uint8Array): unknown {
  if (!bytes.length || bytes.byteLength > MAX_BYTES)
    throw new DemoIntegrityError('SIZE_LIMIT', 'Invalid byte length')
  try {
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)) as unknown
  } catch {
    throw new DemoIntegrityError('INVALID_JSON', 'Expected UTF-8 JSON')
  }
}

// Plain JSON values, sorted by UTF-16 code unit. Independent of system locale.
export function canonicalizeJson(value: unknown): string {
  if (Array.isArray(value)) return '[' + value.map(canonicalizeJson).join(',') + ']'
  if (typeof value === 'object' && value !== null) {
    const obj = value as Record<string, unknown>
    return (
      '{' +
      Object.keys(obj)
        .sort()
        .map((key) => JSON.stringify(key) + ':' + canonicalizeJson(obj[key]))
        .join(',') +
      '}'
    )
  }
  if (value !== null && typeof value !== 'string' && typeof value !== 'boolean' && !Number.isFinite(value))
    throw new DemoIntegrityError('INVALID_JSON', 'Non-JSON primitive')
  return JSON.stringify(value)
}

export function readGraph(bytes: Uint8Array): KnowledgeGraph {
  const data = decodeJson(bytes)
  if (typeof data !== 'object' || data === null || !('synthetic' in data) || data.synthetic !== true)
    throw new DemoIntegrityError('SYNTHETIC_FLAG_REQUIRED', 'Only synthetic graphs are accepted')
  try {
    return parseKnowledgeGraph(data)
  } catch {
    throw new DemoIntegrityError('INVALID_GRAPH', 'Graph schema rejected')
  }
}

export function checkOutcomes(graph: KnowledgeGraph, manifest: DemoManifest) {
  const { artifact, expectedGateOutcomes } = manifest
  if (
    graph.datasetId !== artifact.datasetId ||
    graph.schemaVersion !== artifact.graphSchemaVersion ||
    graph.generatedAt !== manifest.generatedAt
  )
    throw new DemoIntegrityError('METADATA_MISMATCH', 'Dataset, version or generation date differs')
  for (const key of ['scopes', 'nodes', 'edges'] as const) {
    if (artifact.counts[key] !== graph[key].length) throw new DemoIntegrityError('COUNT_MISMATCH', key)
  }
  for (const [agent, policy] of [
    ['localAgent', LOCAL_AGENT_POLICY],
    ['cloudAgent', CLOUD_AGENT_POLICY],
  ] as const) {
    const actual = evaluatePrivacyGate(graph, policy, manifest.generatedAt).summary
    for (const key of ['allowedNodes', 'blockedNodes', 'allowedEdges', 'blockedEdges'] as const) {
      if (actual[key] !== expectedGateOutcomes[agent][key])
        throw new DemoIntegrityError('GATE_OUTCOME_MISMATCH', agent + ' ' + key)
    }
  }
}

export async function verifyDemoBytes(input: Uint8Array, metadata: unknown) {
  const manifest = parseDemoManifest(metadata)
  if (input.byteLength > MAX_BYTES) throw new DemoIntegrityError('SIZE_LIMIT', 'Graph is too large')
  // Only parse an isolated byte copy. A caller could mutate the input while awaiting Web Crypto.
  const bytes = Uint8Array.from(input)
  const canonicalGraph = manifest.artifact.hashMode === 'canonical-json' ? readGraph(bytes) : null
  const digest = await sha256(
    canonicalGraph ? new TextEncoder().encode(canonicalizeJson(canonicalGraph)) : bytes,
  )
  if (digest !== manifest.artifact.sha256)
    throw new DemoIntegrityError('HASH_MISMATCH', 'Graph digest differs')
  const graph = canonicalGraph ?? readGraph(bytes)
  checkOutcomes(graph, manifest)
  return { graph, manifest, digest }
}
