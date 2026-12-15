// Exercise both compiled public entries against the unmodified upstream handoff example.
import assert from 'node:assert/strict'
import { mkdtemp, readdir, readFile, realpath, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { projectForCloud, computeLayout } from 'context-nexus-core'
import { readSignedBridgeSnapshot } from 'context-nexus-core/bridge'
import { verifyRelease, sha256 } from '#bridge'
import { runTwoAssistantsDemo } from '../dist/upstream/examples/two-assistants-handoff/run-demo.js'

const temp = await mkdtemp(join(await realpath(tmpdir()), 'nexus-handoff-'))
try {
  const root = join(temp, 'example')
  const result = await runTwoAssistantsDemo(root)
  assert.equal(result.local_transport_only, true)
  assert.equal(result.private_key_files_found_on_disk, 0)
  assert.equal(result.audit_chain_valid, true)
  const policy = JSON.parse(await readFile(join(root, 'policy.json'), 'utf8'))
  const consumerId = 'assistant-b'
  const documentId = result.document_id
  const files = join(root, 'transport', 'releases')
  const releases = []
  for (const name of await readdir(files)) {
    const release = await readFile(join(files, name))
    const { payload } = verifyRelease(release, policy, Date.now())
    releases.push({ release, payload })
  }
  releases.sort((a, b) => a.payload.sequence - b.payload.sequence)
  const versions = ['0.1.0', '0.2.0', '0.3.0']
  assert.deepEqual(result.versions_published, versions)
  assert.equal(releases.length, versions.length)
  const chain = []
  let checkpoint
  for (const [i, { release, payload }] of releases.entries()) {
    const entry = payload.entries.find((e) => e.document_id === documentId)
    assert.ok(entry)
    const pkg = join(root, 'transport', 'packages', 'sha256-' + entry.manifest_sha256)
    chain.push({
      release,
      manifest: await readFile(join(pkg, 'manifest.json')),
      snapshot: await readFile(join(pkg, 'CANONICAL_CONTEXT_SNAPSHOT.md')),
    })
    const adapted = readSignedBridgeSnapshot(chain, {
      policy,
      consumerId,
      documentId,
      synthetic: true,
      checkpoint,
    })
    const receipt = join(
      root,
      'state',
      consumerId,
      documentId,
      'verified',
      'sha256-' + sha256(release) + '.json',
    )
    assert.deepEqual(adapted.checkpoint, JSON.parse(await readFile(receipt, 'utf8')))
    assert.equal(adapted.checkpoint.context_version, versions[i])
    const view = projectForCloud(adapted.graph)
    assert.ok(view.nodes.length > 0)
    assert.equal(computeLayout(view, 'radial').size, view.nodes.length)
    checkpoint = adapted.checkpoint
  }
  console.log(
    '[OK] Bridge v0.1.0 handoff matched all original checkpoints for',
    documentId,
    versions.join(' -> '),
  )
} finally {
  await rm(temp, { recursive: true, force: true })
}
