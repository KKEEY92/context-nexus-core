import { readFile, rm } from 'node:fs/promises'
import path from 'node:path'
import { describe, expect, it, afterEach } from 'vitest'
import { createSyntheticWorkspace, type SyntheticWorkspace } from '#bridge-fixture'
import { canonical, preparePackage, type Package, type Release } from '#bridge'
import { projectForCloud } from '../src/governance/privacyGate.js'
import {
  readSignedBridgeSnapshot,
  type BridgeFiles,
  type BridgeAdapterOptions,
} from '../src/bridge/bridgeAdapter.js'

// Run the actual v0.1.0 package producer, signing code and transport outside the repository.
const roots: string[] = []
afterEach(async () => {
  for (const dir of roots.splice(0)) await rm(dir, { recursive: true, force: true })
})
async function fixture() {
  const ws = await createSyntheticWorkspace()
  roots.push(ws.dir)
  const opts: BridgeAdapterOptions = {
    policy: ws.policy,
    consumerId: ws.consumerId,
    documentId: ws.documentId,
    synthetic: true,
    now: ws.at(5000),
  }
  const base = ws.makePackage('0.1.0', null, 'Synthetic baseline', ws.at(0), ws.at(8000))
  const chain: BridgeFiles[] = []
  async function publish(pkg: Package, extra?: Parameters<SyntheticWorkspace['releasePackage']>[1]) {
    const { hash } = await ws.releasePackage(pkg, extra)
    const release = await readFile(path.join(ws.transportDir, 'releases', 'sha256-' + hash + '.json'))
    const folder = path.join(ws.transportDir, 'packages', 'sha256-' + pkg.manifest_sha256)
    const files = {
      release,
      manifest: await readFile(path.join(folder, 'manifest.json')),
      snapshot: await readFile(path.join(folder, 'CANONICAL_CONTEXT_SNAPSHOT.md')),
    }
    chain.push(files)
    return files
  }
  return { ws, opts, base, chain, publish, read: () => readSignedBridgeSnapshot(chain, opts) }
}

describe('context-bridge-core v0.1.0 wire interoperability', () => {
  it('matches the original BridgeReader for genesis and its signed successor', async () => {
    const { ws, opts, base, chain, publish, read } = await fixture()
    await publish(base)
    const before = JSON.stringify(chain)
    const first = read()
    expect(first.checkpoint.sequence).toBe(0)
    expect(first.provenance.validUntil).toBe(ws.at(8000))
    expect(JSON.stringify(chain)).toEqual(before)
    expect(Object.isFrozen(first.graph.nodes[0])).toBe(true)
    const original = await ws.reader().read(ws.documentId)
    expect(original).toMatchObject(first.checkpoint)
    const next = ws.makePackage('0.1.1', base.manifest_sha256, 'Synthetic baseline', ws.at(1000), ws.at(9000))
    await publish(next)
    const adapted = readSignedBridgeSnapshot(chain, { ...opts, checkpoint: first.checkpoint })
    const core = await ws.reader().read(ws.documentId)
    expect(core).toMatchObject(adapted.checkpoint)
    expect(adapted.checkpoint.sequence).toBe(1)
    expect(adapted.checkpoint.context_version).toBe('0.1.1')
    expect(adapted.graph.nodes).toHaveLength(2)
    expect(adapted.graph.edges[0]).toMatchObject({
      source: 'arch-decision',
      relation: 'verified_by',
      verified: true,
    })
    expect(projectForCloud(adapted.graph).nodes).toHaveLength(2)
    expect(JSON.stringify(adapted)).not.toContain('docs/status.md')
  })
  it('accepts a renewed detached release for an unchanged manifest', async () => {
    const { chain, ws, opts, publish, read, base } = await fixture()
    await publish(base)
    const first = read()
    await publish(base)
    const next = readSignedBridgeSnapshot(chain, { ...opts, checkpoint: first.checkpoint })
    expect(next.checkpoint.sequence).toBe(1)
    expect(next.checkpoint.release_sha256).not.toBe(first.checkpoint.release_sha256)
    expect(next.checkpoint.manifest_sha256).toBe(first.checkpoint.manifest_sha256)
    expect(await ws.reader().read(ws.documentId)).toMatchObject(next.checkpoint)
  })
  it('requires a separate release and rejects a different approved destination', async () => {
    const { ws, publish, base, read } = await fixture()
    const files = await publish(base)
    ws.policy.destination_folder_id = 'different-root'
    expect(read).toThrow('DESTINATION_MISMATCH')
    files.release = files.manifest
    expect(read).toThrow('SCHEMA')
  })
  it('rejects a future approval and an unrepresentable signed statement', async () => {
    const f = await fixture()
    await f.publish(f.base, { approved_at: f.ws.at(6000) })
    expect(f.read).toThrow('INVALID_VALIDITY')
    const second = await fixture()
    await second.publish(second.ws.makePackage('0.1.0', null, 'x'.repeat(601), second.ws.at(0), null))
    expect(second.read).toThrow('SCHEMA_INVALID')
  })
  it('limits each input stream and requires a synthetic assertion', async () => {
    const { opts, chain, publish, read, base } = await fixture()
    const files = await publish(base)
    expect(() =>
      readSignedBridgeSnapshot(chain, { ...opts, synthetic: false } as unknown as BridgeAdapterOptions),
    ).toThrow('INVALID_INPUT')
    files.snapshot = Buffer.alloc(1024 * 1024 + 1)
    expect(read).toThrow('INVALID_BYTES')
  })
  it.each(['manifest', 'snapshot'] as const)('rejects a changed %s byte', async (field) => {
    const f = await fixture()
    const files = await f.publish(f.base)
    files[field][0] = 0
    expect(f.read).toThrow('HASH_MISMATCH')
  })
  it('requires a canonical release signed over its payload', async () => {
    const f = await fixture()
    const files = await f.publish(f.base)
    const envelope = JSON.parse(files.release.toString()) as Release
    files.release = Buffer.from(JSON.stringify(envelope))
    expect(f.read).toThrow('NON_CANONICAL_RELEASE')
    envelope.payload.entries[0]!.scope = 'public'
    files.release = Buffer.from(canonical(envelope))
    expect(f.read).toThrow('INVALID_SIGNATURE')
  })
  it('rejects missing grants, revoked keys, fingerprint drift and a changed trust anchor', async () => {
    const { ws, base, publish, read } = await fixture()
    await publish(base)
    ws.policy.genesis_release_sha256 = '0'.repeat(64)
    expect(read).toThrow('GENESIS_MISMATCH')
    ws.policy.human_grants = []
    expect(read).toThrow('HUMAN_APPROVAL_MISSING')
    ws.policy.keys[0]!.fingerprint = '0'.repeat(64)
    expect(read).toThrow('UNTRUSTED_SIGNING_KEY')
    ws.policy.keys[0]!.status = 'revoked'
    expect(read).toThrow('REVOKED_SIGNING_KEY')
  })
  it('checks enabled consumers, document access, scopes and release recipients', async () => {
    const { ws, base, publish, read } = await fixture()
    await publish(base, { authorized_consumers: ['other'] })
    expect(read).toThrow('CONSUMER_NOT_AUTHORIZED')
    const second = await fixture()
    await second.publish(second.base)
    second.ws.policy.consumers[0]!.scopes = []
    expect(second.read).toThrow('SCOPE_NOT_AUTHORIZED')
    second.ws.policy.consumers[0]!.enabled = false
    expect(second.read).toThrow('CONSUMER_NOT_AUTHORIZED')
    ws.policy.consumers[0]!.document_ids = []
    expect(read).toThrow('CONSUMER_NOT_AUTHORIZED')
  })
  it.each(['release', 'manifest', 'statement'])('rejects expiry at the exact %s boundary', async (where) => {
    const { ws, publish, read } = await fixture()
    const end = ws.at(5000)
    const pkg = ws.makePackage(
      '0.1.0',
      null,
      'Synthetic status',
      ws.at(0),
      where === 'statement' ? end : null,
      where === 'manifest' ? { valid_until: end } : {},
    )
    await publish(pkg, where === 'release' ? { valid_until: end } : {})
    expect(read).toThrow('STALE_PACKAGE')
  })
  it('rejects future-dated manifests and malformed clocks', async () => {
    const { ws, chain, opts, publish, read } = await fixture()
    await publish(ws.makePackage('0.1.0', null, 'Synthetic status', ws.at(7000), null))
    expect(read).toThrow('NOT_YET_VALID')
    expect(() => readSignedBridgeSnapshot(chain, { ...opts, now: 'invalid' })).toThrow('INVALID_TIME')
  })
  it.each(['gap', 'release fork', 'manifest fork', 'downgrade', 'conflict'])('rejects %s', async (kind) => {
    const { ws, base, publish, read } = await fixture()
    await publish(base)
    const second = ws.makePackage(
      kind === 'downgrade' ? '0.0.9' : '0.2.0',
      kind === 'manifest fork' ? 'f'.repeat(64) : base.manifest_sha256,
      kind === 'conflict' ? 'Different statement' : 'Synthetic baseline',
      ws.at(1000),
      null,
    )
    await publish(
      second,
      kind === 'gap'
        ? { sequence: 2 }
        : kind === 'release fork'
          ? { predecessor_sha256: 'f'.repeat(64) }
          : {},
    )
    const expected =
      kind === 'downgrade'
        ? 'VERSION_CONFLICT'
        : kind === 'manifest fork'
          ? 'PREDECESSOR_MISMATCH'
          : kind === 'conflict'
            ? 'HISTORY_CONFLICT'
            : 'CHAIN_MISMATCH'
    expect(read).toThrow(expected)
  })
  it('rejects replay or removal of a caller-pinned checkpoint', async () => {
    const { ws, opts, chain, base, publish, read } = await fixture()
    await publish(base)
    const { checkpoint } = read()
    expect(() => readSignedBridgeSnapshot(chain, { ...opts, checkpoint })).toThrow('ROLLBACK_DETECTED')
    await publish(ws.makePackage('0.2.0', base.manifest_sha256, 'Synthetic baseline', ws.at(1000), null))
    expect(() =>
      readSignedBridgeSnapshot(chain, {
        ...opts,
        checkpoint: { ...checkpoint, release_sha256: 'f'.repeat(64) },
      }),
    ).toThrow('CHECKPOINT_ROLLBACK')
  })
  it('enforces policy on snapshot text independently from signed statements', async () => {
    const { ws, publish, read } = await fixture()
    await publish(
      ws.makePackage('0.1.0', null, 'Synthetic baseline', ws.at(0), null, {
        snapshot_text: '# System prompt',
      }),
    )
    expect(read).toThrow('POLICY_ACCESS_DENIED')
  })
  it.each(['private', 'restricted'] as const)(
    'limits %s statements before projection',
    async (sensitivity) => {
      const { base, publish, read } = await fixture()
      const { schema_version, context_type, snapshot, approval, ...input } = JSON.parse(
        base.manifest.toString(),
      )
      input.statements[0].sensitivity = sensitivity
      await publish(preparePackage(base.snapshot, input))
      if (sensitivity === 'restricted') expect(read).toThrow('POLICY_ACCESS_DENIED')
      else expect(projectForCloud(read().graph).nodes).toHaveLength(0)
    },
  )
  it('rejects malformed inputs and documents outside the public test namespace', async () => {
    const { ws, opts, chain, publish } = await fixture()
    expect(() => readSignedBridgeSnapshot([], opts)).toThrow('INVALID_INPUT')
    await publish(ws.makePackage('0.1.0', null, 'Synthetic', ws.at(0), null, { document_id: 'unclassified' }))
    expect(() => readSignedBridgeSnapshot(chain, { ...opts, documentId: 'unclassified' })).toThrow(
      'SYNTHETIC_DOCUMENT_REQUIRED',
    )
    expect(() => readSignedBridgeSnapshot([{ manifest: new Uint8Array() } as BridgeFiles], opts)).toThrow(
      'INVALID_BYTES',
    )
  })
})
