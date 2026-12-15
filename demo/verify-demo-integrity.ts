import { createHash, timingSafeEqual } from 'node:crypto'
import { closeSync, constants, fstatSync, lstatSync, openSync, readFileSync, realpathSync } from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import {
  canonicalizeJson,
  checkOutcomes,
  decodeJson,
  DemoIntegrityError,
  MAX_BYTES,
  readGraph,
} from '../src/engine/integrity.js'
import type { KnowledgeGraph } from '../src/schema/graph.schema.js'
import { GRAPH_PATH, parseDemoManifest, type DemoManifest } from '../src/schema/manifest.schema.js'
export { canonicalizeJson, DemoIntegrityError, type DemoIntegrityErrorCode } from '../src/engine/integrity.js'

type HashMode = DemoManifest['artifact']['hashMode']
export interface DemoIntegrityReport {
  manifestPath: string
  artifactPath: string
  datasetId: string
  hashMode: HashMode
  sha256: string
  counts: DemoManifest['artifact']['counts']
  verifiedAt: string
}

export function computeSha256(data: Buffer | string) {
  return createHash('sha256').update(data).digest('hex')
}
export function computeArtifactHash(raw: Buffer, graph: KnowledgeGraph, mode: HashMode) {
  return computeSha256(mode === 'canonical-json' ? canonicalizeJson(graph) : raw)
}

function readWithin(root: string, relative: string, missing: 'MANIFEST_MISSING' | 'ARTIFACT_MISSING') {
  if (!/^demo\/[a-zA-Z0-9][a-zA-Z0-9._-]*\.json$/.test(relative) || relative.includes('..'))
    throw new DemoIntegrityError('PATH_TRAVERSAL', 'Expected a direct demo JSON file')
  const file = path.join(root, relative)
  const folder = lstatSync(path.join(root, 'demo'), { throwIfNoEntry: false })
  if (!folder) throw new DemoIntegrityError(missing, 'Missing demo folder')
  if (!folder.isDirectory()) throw new DemoIntegrityError('PATH_TRAVERSAL', 'Unsafe demo folder')
  const item = lstatSync(file, { throwIfNoEntry: false })
  if (!item) throw new DemoIntegrityError(missing, 'Missing demo file')
  if (!item.isFile() || item.nlink !== 1 || realpathSync(file) !== file)
    throw new DemoIntegrityError('PATH_TRAVERSAL', 'Expected a regular, unlinked file')
  const fd = openSync(file, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0))
  try {
    const stat = fstatSync(fd)
    if (stat.ino !== item.ino || stat.dev !== item.dev || !stat.isFile())
      throw new DemoIntegrityError('PATH_TRAVERSAL', 'File changed during verification')
    if (stat.size > MAX_BYTES) throw new DemoIntegrityError('SIZE_LIMIT', 'Demo input is too large')
    return { file, bytes: readFileSync(fd) }
  } finally {
    closeSync(fd)
  }
}

export function verifyDemoIntegrity(
  options: { repoRoot?: string; manifestRelativePath?: string } = {},
): DemoIntegrityReport {
  const root = realpathSync(options.repoRoot ?? path.resolve(import.meta.dirname, '..'))
  const metadata = readWithin(
    root,
    options.manifestRelativePath ?? 'demo/synthetic-manifest.json',
    'MANIFEST_MISSING',
  )
  const raw = decodeJson(metadata.bytes)
  if (
    raw &&
    typeof raw === 'object' &&
    'artifact' in raw &&
    raw.artifact &&
    typeof raw.artifact === 'object' &&
    'path' in raw.artifact &&
    raw.artifact.path !== GRAPH_PATH
  )
    throw new DemoIntegrityError('PATH_TRAVERSAL', 'Artifact must use the pinned demo path')
  let manifest: DemoManifest
  try {
    manifest = parseDemoManifest(raw)
  } catch {
    throw new DemoIntegrityError('INVALID_MANIFEST', 'Manifest schema rejected')
  }
  const { artifact } = manifest
  const { file, bytes } = readWithin(root, artifact.path, 'ARTIFACT_MISSING')
  const graph = artifact.hashMode === 'canonical-json' ? readGraph(bytes) : null
  const digest = graph ? computeArtifactHash(bytes, graph, artifact.hashMode) : computeSha256(bytes)
  if (!timingSafeEqual(Buffer.from(digest, 'hex'), Buffer.from(artifact.sha256, 'hex'))) {
    throw new DemoIntegrityError('HASH_MISMATCH', 'Demo graph digest differs', {
      expected: artifact.sha256,
      actual: digest,
      hashMode: artifact.hashMode,
    })
  }
  checkOutcomes(graph ?? readGraph(bytes), manifest)
  return {
    manifestPath: metadata.file,
    artifactPath: file,
    datasetId: artifact.datasetId,
    hashMode: artifact.hashMode,
    sha256: digest,
    counts: artifact.counts,
    verifiedAt: new Date().toISOString(),
  }
}

const entry = process.argv[1]
if (entry && import.meta.url === pathToFileURL(path.resolve(entry)).href) {
  try {
    const report = verifyDemoIntegrity()
    console.log('[OK]', report.datasetId, report.hashMode, report.sha256, report.counts)
  } catch (error) {
    if (error instanceof DemoIntegrityError) console.error(error.message, error.details ?? '')
    else console.error('Demo verification failed')
    process.exitCode = 1
  }
}
