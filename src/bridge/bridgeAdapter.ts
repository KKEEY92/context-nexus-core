import {
  BridgeError,
  checkpointSchema,
  evaluateContextAccess,
  newerVersion,
  parsePolicy,
  sha256,
  statementDelta,
  verifyPackage,
  verifyRelease,
  type Checkpoint,
  type ContextItem,
  type Manifest,
} from '#bridge'
import { parseKnowledgeGraph, TimeSchema, type GraphNode, type GraphEdge } from '../schema/graph.schema.js'
import { MAX_BYTES } from '../engine/integrity.js'

/** These are the three original byte streams, never a re-serialized envelope. */
export interface BridgeFiles {
  readonly release: Uint8Array
  readonly manifest: Uint8Array
  readonly snapshot: Uint8Array
}
export interface BridgeAdapterOptions {
  readonly policy: unknown
  readonly consumerId: string
  readonly documentId: string
  readonly synthetic: true
  readonly checkpoint?: Checkpoint
  readonly now?: Date | string
}

export class BridgeAdapterError extends Error {
  readonly code: string
  constructor(code: string) {
    super(code)
    this.name = 'BridgeAdapterError'
    this.code = code
  }
}
function reject(code: string): never {
  throw new BridgeAdapterError(code)
}
function copy(bytes: Uint8Array) {
  if (!(bytes instanceof Uint8Array) || bytes.byteLength < 1 || bytes.byteLength > MAX_BYTES)
    reject('INVALID_BYTES')
  return Buffer.from(bytes)
}

function verifiedContent(m: Manifest, snapshot: Buffer, consumerId: string, scopes: string[]) {
  const items: ContextItem[] = [
    {
      id: m.document_id + ':snapshot',
      scope: m.scope,
      sensitivity: m.sensitivity ?? 'public',
      sourceRef: m.snapshot.file,
      content: snapshot.toString('utf8'),
      explicitApproval: m.explicit_approval ?? false,
    },
    ...m.statements.map((s) => ({
      id: s.id,
      scope: m.scope,
      sensitivity: s.sensitivity ?? m.sensitivity ?? 'public',
      sourceRef: s.source_ref,
      content: s.value,
      explicitApproval: s.explicit_approval ?? m.explicit_approval ?? false,
    })),
  ]
  const decision = evaluateContextAccess(items, { assistantId: consumerId, allowedScopes: scopes })
  if (!decision.allowed || decision.sanitizedItems.length !== items.length) reject('POLICY_ACCESS_DENIED')
  return decision.sanitizedItems
}

type SafeItems = ReturnType<typeof verifiedContent>
function project(m: Manifest, items: SafeItems) {
  // A non-public item keeps the entire document local, even if a statement narrows its own classification.
  const shareable =
    items.every((item) => item.sensitivity === 'public') &&
    (m.scope === 'public' || m.scope === 'architecture')
  const scope = shareable ? m.scope : 'operations'
  const nodes: GraphNode[] = []
  const edges: GraphEdge[] = []
  const seen = new Set<string>()
  for (const [i, s] of m.statements.entries()) {
    const item = items[i + 1]!
    const sourceId = 'source-' + sha256(s.source_ref)
    const sourceRef = 'synthetic://bridge/' + s.source_sha256
    const verified = s.evidence_state === 'VERIFIED'
    const common = { scope, sourceRef, timestamp: m.created_at }
    if (!seen.has(sourceId)) {
      seen.add(sourceId)
      nodes.push({
        ...common,
        id: sourceId,
        type: 'concept',
        cluster: 'sources',
        label: 'Source ' + s.source_sha256.slice(0, 12),
        summary: 'Source digest declared by the signed manifest.',
        confidence: 1,
      })
    }
    nodes.push({
      ...common,
      timestamp: s.observed_at,
      id: s.id,
      type: 'concept',
      cluster: 'statements',
      label: s.id,
      summary: item.content,
      confidence: verified ? 1 : 0,
    })
    edges.push({
      id: 'binding-' + sha256(s.id),
      source: s.id,
      target: sourceId,
      relation: 'verified_by',
      verified,
      timestamp: m.created_at,
    })
  }
  return parseKnowledgeGraph({
    schemaVersion: '1.0.0',
    datasetId: m.document_id,
    synthetic: true,
    generatedAt: m.created_at,
    description: 'Synthetic statement and source bindings',
    scopes: [{ id: scope, label: scope, cloudAllowed: shareable }],
    nodes,
    edges,
  })
}

function freeze<T>(value: T): T {
  if (value && typeof value === 'object') {
    for (const child of Object.values(value)) freeze(child)
    Object.freeze(value)
  }
  return value
}

/** Read one synthetic document from an ordered, complete v0.1.0 release chain. */
function readChain(chain: readonly BridgeFiles[], options: BridgeAdapterOptions) {
  if (!Array.isArray(chain) || !chain.length || chain.length > 64 || options.synthetic !== true)
    reject('INVALID_INPUT')
  const { consumerId, documentId } = options
  if (!documentId.startsWith('synthetic.') && documentId !== 'meridian-cli.project-status')
    reject('SYNTHETIC_DOCUMENT_REQUIRED')
  if (
    options.now !== undefined &&
    !(options.now instanceof Date) &&
    !TimeSchema.safeParse(options.now).success
  )
    reject('INVALID_TIME')
  const now = options.now === undefined ? Date.now() : new Date(options.now).getTime()
  if (!Number.isFinite(now)) reject('INVALID_TIME')
  const policy = parsePolicy(options.policy)
  const consumer = policy.consumers.find((c) => c.consumer_id === consumerId)
  if (!consumer?.enabled || !consumer.document_ids.includes(documentId)) reject('CONSUMER_NOT_AUTHORIZED')
  if (!policy.genesis_release_sha256) reject('TRUST_ANCHOR_MISSING')
  const checkpoint = options.checkpoint === undefined ? null : checkpointSchema.parse(options.checkpoint)
  if (checkpoint && checkpoint.sequence >= chain.length - 1) reject('ROLLBACK_DETECTED')

  let preceding: Checkpoint | undefined
  let previous: Manifest | undefined
  let head: SafeItems | undefined
  let expires = 0
  for (const [index, files] of chain.entries()) {
    const signed = copy(files.release)
    const releaseHash = sha256(signed)
    // The pinned upstream implementation verifies canonical bytes, SPKI, signature,
    // human grant, destination and approval time. No private key or storage API is needed.
    const { payload: p } = verifyRelease(signed, policy, now)
    if (!index && releaseHash !== policy.genesis_release_sha256) reject('GENESIS_MISMATCH')
    if (p.sequence !== index || p.predecessor_sha256 !== (preceding?.release_sha256 ?? null))
      reject('CHAIN_MISMATCH')
    if (!p.authorized_consumers.includes(consumerId)) reject('CONSUMER_NOT_AUTHORIZED')
    const entry = p.entries.find((e) => e.document_id === documentId)
    if (!entry || !consumer.scopes.includes(entry.scope)) reject('SCOPE_NOT_AUTHORIZED')
    const snapshot = copy(files.snapshot)
    const m = verifyPackage(copy(files.manifest), snapshot, entry)
    if (
      m.document_id !== documentId ||
      m.issuer !== p.issuer ||
      m.scope !== entry.scope ||
      m.context_version !== entry.context_version
    )
      reject('ENTRY_MISMATCH')
    if (Date.parse(m.created_at) > now || Date.parse(m.observed_at) > now) reject('NOT_YET_VALID')
    if (Date.parse(m.valid_until) <= Date.parse(m.created_at)) reject('INVALID_VALIDITY')
    if (previous && entry.manifest_sha256 !== preceding?.manifest_sha256) {
      if (m.predecessor_manifest_sha256 !== preceding?.manifest_sha256) reject('PREDECESSOR_MISMATCH')
      if (
        !newerVersion(m.context_version, previous.context_version) ||
        Date.parse(m.observed_at) <= Date.parse(previous.observed_at)
      )
        reject('VERSION_CONFLICT')
      if (statementDelta(previous, m).conflicts.length) reject('HISTORY_CONFLICT')
    } else if (!previous && m.predecessor_manifest_sha256 !== null) reject('PREDECESSOR_MISMATCH')

    const cp: Checkpoint = {
      sequence: p.sequence,
      release_sha256: releaseHash,
      manifest_sha256: entry.manifest_sha256,
      snapshot_sha256: entry.snapshot_sha256,
      context_version: m.context_version,
    }
    if (
      checkpoint?.sequence === index &&
      (Object.keys(cp) as (keyof Checkpoint)[]).some((k) => checkpoint[k] !== cp[k])
    )
      reject('CHECKPOINT_ROLLBACK')
    head = verifiedContent(m, snapshot, consumerId, consumer.scopes)
    previous = m
    preceding = cp
    expires = Math.min(
      Date.parse(p.valid_until),
      Date.parse(m.valid_until),
      ...m.statements.map((s) => (s.valid_until === null ? Infinity : Date.parse(s.valid_until))),
    )
  }
  if (!previous || !preceding || !head) reject('INVALID_INPUT')
  if (now >= expires) reject('STALE_PACKAGE')
  return freeze({
    graph: project(previous, head),
    checkpoint: preceding,
    provenance: {
      documentId,
      consumerId,
      validUntil: new Date(expires).toISOString(),
      verifiedAt: new Date(now).toISOString(),
      statementCount: previous.statements.length,
    },
  })
}

export function readSignedBridgeSnapshot(chain: readonly BridgeFiles[], options: BridgeAdapterOptions) {
  try {
    return readChain(chain, options)
  } catch (error) {
    if (error instanceof BridgeAdapterError) throw error
    throw new BridgeAdapterError(error instanceof BridgeError ? error.code : 'SCHEMA_INVALID')
  }
}
