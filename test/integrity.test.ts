import { afterEach, describe, expect, it } from 'vitest'
import { appendFileSync, mkdtempSync, mkdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  canonicalizeJson,
  computeSha256,
  DemoIntegrityError,
  verifyDemoIntegrity,
} from '../demo/verify-demo-integrity.js'
import { verifyDemoBytes } from '../src/engine/integrity.js'
import { demo, meta, bytes } from './fixture.js'

const roots: string[] = []
function copy() {
  const root = mkdtempSync(join(tmpdir(), 'helios-check-'))
  roots.push(root)
  const folder = join(root, 'demo')
  mkdirSync(folder)
  const file = join(root, meta.artifact.path)
  const manifest = join(folder, 'synthetic-manifest.json')
  writeFileSync(file, bytes)
  writeFileSync(manifest, JSON.stringify(meta))
  return { root, file, manifest, check: () => verifyDemoIntegrity({ repoRoot: root }) }
}
afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true })
})

describe('Byte integrity and semantic agreement', () => {
  it('checks committed bytes with both verifiers', async () => {
    const report = verifyDemoIntegrity()
    expect(report.sha256).toBe(computeSha256(bytes))
    expect(report.counts).toEqual({ scopes: 4, nodes: 12, edges: 14 })
    expect((await verifyDemoBytes(bytes, meta)).digest).toBe(report.sha256)
  })
  it('rejects one additional whitespace byte against the committed digest', async () => {
    const { check, file } = copy()
    expect(check().sha256).toBe(meta.artifact.sha256)
    appendFileSync(file, '\n')
    expect(check).toThrow(DemoIntegrityError)
    expect(check).toThrow(/HASH_MISMATCH/)
    await expect(verifyDemoBytes(Buffer.concat([bytes, Buffer.from('\n')]), meta)).rejects.toMatchObject({
      code: 'HASH_MISMATCH',
    })
  })
  it('rejects a one-byte mutation before parsing raw JSON', async () => {
    const bad = Buffer.from(bytes)
    bad[0] = 0
    await expect(verifyDemoBytes(bad, meta)).rejects.toThrow(/HASH_MISMATCH/)
  })
  it('takes an immutable byte snapshot for Web Crypto', async () => {
    const target = Buffer.from(bytes)
    const promise = verifyDemoBytes(target, meta)
    target.fill(0)
    expect((await promise).graph).toEqual(demo)
  })
  it('keeps canonical mode separate and deterministic', async () => {
    const canonical = structuredClone(meta)
    canonical.artifact.hashMode = 'canonical-json'
    canonical.artifact.sha256 = computeSha256(canonicalizeJson(demo))
    const { check, file, manifest } = copy()
    writeFileSync(manifest, JSON.stringify(canonical))
    appendFileSync(file, '\n')
    expect(check().sha256).toBe(canonical.artifact.sha256)
    expect((await verifyDemoBytes(bytes, canonical)).digest).toBe(canonical.artifact.sha256)
    expect(canonicalizeJson({ a: 2, Z: 1 })).toBe('{"Z":1,"a":2}')
  })
  it('rejects placeholder hashes, edited counts and shifted gate totals', () => {
    const { check, manifest } = copy()
    const changed = structuredClone(meta)
    changed.artifact.sha256 = '0'.repeat(64)
    writeFileSync(manifest, JSON.stringify(changed))
    expect(check).toThrow(/HASH_MISMATCH/)
    changed.artifact.sha256 = meta.artifact.sha256
    changed.artifact.counts.scopes++
    writeFileSync(manifest, JSON.stringify(changed))
    expect(check).toThrow(/COUNT_MISMATCH/)
    changed.artifact.counts.scopes--
    changed.expectedGateOutcomes.cloudAgent.blockedNodes++
    changed.expectedGateOutcomes.cloudAgent.allowedNodes--
    writeFileSync(manifest, JSON.stringify(changed))
    expect(check).toThrow(/GATE_OUTCOME_MISMATCH/)
  })
  it('rejects non-synthetic content even when rehashed', () => {
    const { check, manifest, file } = copy()
    const modified = JSON.stringify({ ...demo, synthetic: false })
    writeFileSync(file, modified)
    writeFileSync(
      manifest,
      JSON.stringify({ ...meta, artifact: { ...meta.artifact, sha256: computeSha256(modified) } }),
    )
    expect(check).toThrow(/SYNTHETIC_FLAG_REQUIRED/)
  })
  it('checks both paths and refuses symlinks', () => {
    const { check, root, manifest, file } = copy()
    expect(() => verifyDemoIntegrity({ repoRoot: root, manifestRelativePath: '../manifest.json' })).toThrow(
      /PATH_TRAVERSAL/,
    )
    writeFileSync(
      manifest,
      JSON.stringify({ ...meta, artifact: { ...meta.artifact, path: '../graph.json' } }),
    )
    expect(check).toThrow(/PATH_TRAVERSAL/)
    writeFileSync(manifest, JSON.stringify(meta))
    rmSync(file)
    expect(check).toThrow(/ARTIFACT_MISSING/)
    symlinkSync(manifest, file)
    expect(check).toThrow(/PATH_TRAVERSAL/)
    rmSync(manifest)
    expect(check).toThrow(/MANIFEST_MISSING/)
  })
})
