import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { parseKnowledgeGraph } from '../src/schema/graph.schema.js'
import { GRAPH_PATH, parseDemoManifest } from '../src/schema/manifest.schema.js'

const root = resolve(import.meta.dirname, '..')
const generated = new Set(['dist', 'node_modules', 'coverage', '.vite'])
const manifestPath = 'demo/synthetic-manifest.json'
const demoFiles = [GRAPH_PATH, manifestPath, 'demo/verify-demo-integrity.ts']
const screenshot = 'docs/workbench.jpg'
// Only the reviewed browser capture may be binary. Check the bytes, including metadata.
const screenshotHash = '970b847ba0b6ef124a7a6758923fe72b7f9275c8c0114ab29b8ead0194f0fb77'
const domains = new Set(['example.com', 'example.org', 'example.invalid', 'users.noreply.github.com'])
const patterns: [string, RegExp][] = [
  [
    'home directory',
    /(?:\/(?:Users|home)\/[^\\/\s"']+|[a-z]:[\\/]+Users[\\/]+[^\\/\s"']+|\/root\/[a-z0-9._-]+)/i,
  ],
  ['internal host', /\b(?:[a-z\d-]+\.)+(?:local|internal|lan|corp|intranet)\b(?!\.)/i],
  ['private endpoint', /https?:\/\/(?:10\.|172\.(?:1[6-9]|2\d|3[01])\.|192\.168\.|169\.254\.|\[f[cd])/i],
  ['GitHub token', /\b(?:gh[pousr]_[\w-]{20,}|github_pat_[\w-]{20,})/],
  [
    'cloud key',
    /\b(?:AIza[\w-]{30,}|(?:AKIA|ASIA)[A-Z0-9]{16}|sk-(?:proj-)?[\w-]{24,}|xox[baprs]-[\w-]{16,})/,
  ],
  ['key material', /-----BEGIN (?:[A-Z0-9 ]+ )?(?:PRIVATE|PUBLIC) KEY-----/],
  [
    'credential assignment',
    /(?:api[_-]?key|access[_-]?token|password|client[_-]?secret)["']?\s*[:=]\s*["']?[\w.+/=-]{8,}/i,
  ],
  ['non-synthetic marker', /["']?synthetic(?:Only)?["']?\s*:\s*false/i],
]
function scanText(text: string) {
  const hits = patterns.filter(([, rule]) => rule.test(text)).map(([name]) => name)
  for (const match of text.matchAll(/\b[\w.%+-]+@([\w.-]+\.[a-z]{2,})\b/gi)) {
    if (!domains.has(match[1]!.toLowerCase())) hits.push('personal email')
  }
  return hits
}
function forbidden(path: string) {
  return (
    path
      .split('/')
      .some(
        (part) =>
          generated.has(part) ||
          (/^(?:\.env(?:\..*)?|\.DS_Store|\.npmrc|\.netrc|id_rsa|id_ed25519|(?:credentials?|tokens?|secrets?)(?:\..*)?)$/i.test(
            part,
          ) &&
            path !== '.env.example'),
      ) ||
    (/\.(?:pem|key|p12|pfx|crt|der|sqlite\d*|db|bak|log|zip|pdf|tgz|jpe?g|png|gif|webp|woff2?)$/i.test(
      path,
    ) &&
      path !== screenshot) ||
    (path.startsWith('demo/') && !demoFiles.includes(path))
  )
}

function scan(path: string, bytes: Buffer): string[] {
  if (forbidden(path)) return ['forbidden file']
  if (path === screenshot)
    return createHash('sha256').update(bytes).digest('hex') === screenshotHash ? [] : ['unreviewed image']
  if (bytes.includes(0)) return ['binary data']
  let text: string
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    return ['non-UTF-8 data']
  }
  const hits = scanText(path + '\n' + text)
  if (path === '.env.example' && !text.split(/\r?\n/).every((line) => /^(?:#.*|[A-Z_]+=)?$/.test(line)))
    hits.push('nonempty configuration')
  // Only test code may construct deliberately invalid marker values for negative cases.
  if (path.startsWith('test/') && path.endsWith('.ts'))
    return hits.filter((h) => h !== 'non-synthetic marker')
  return hits
}
function walk(dir = ''): string[] {
  const hits: string[] = []
  for (const item of readdirSync(join(root, dir), { withFileTypes: true })) {
    const path = dir + item.name
    if (path === '.git' || (item.isDirectory() && generated.has(path))) continue
    if (item.isDirectory()) hits.push(...walk(path + '/'))
    else if (!item.isFile()) hits.push('link or special file')
    else
      for (const violation of scan(path, readFileSync(join(root, path)))) hits.push(path + ' — ' + violation)
  }
  return hits
}

describe('Clean-room boundary', () => {
  it('scans the working tree including this guard', () => {
    expect(walk()).toEqual([])
  })
  it('also checks staged blobs, file modes and force-added build outputs in a Git checkout', () => {
    if (!existsSync(join(root, '.git'))) return // A source archive has no index.
    const git = (...args: string[]) => execFileSync('git', args, { cwd: root })
    const hits: string[] = []
    for (const entry of git('ls-files', '--stage', '-z').toString().split('\0').filter(Boolean)) {
      const tab = entry.indexOf('\t')
      const [mode, hash, stage] = entry.slice(0, tab).split(' ')
      const path = entry.slice(tab + 1)
      if (!hash || stage !== '0' || !/^100(?:644|755)$/.test(mode ?? '')) hits.push('unexpected index entry')
      else for (const reason of scan(path, git('cat-file', 'blob', hash))) hits.push(path + ' — ' + reason)
    }
    expect(hits).toEqual([])
  })
  it('requires a single pinned, synthetic demo and reviewed screenshot', () => {
    expect(
      readdirSync(join(root, 'demo'))
        .map((p) => 'demo/' + p)
        .sort(),
    ).toEqual([...demoFiles].sort())
    const manifest = parseDemoManifest(JSON.parse(readFileSync(join(root, manifestPath), 'utf8')))
    expect(manifest.artifact.hashMode).toBe('raw-file-bytes')
    const graph = parseKnowledgeGraph(JSON.parse(readFileSync(join(root, GRAPH_PATH), 'utf8')))
    expect(graph.nodes.every((n) => n.sourceRef.startsWith('synthetic://'))).toBe(true)
    expect(scan(screenshot, readFileSync(join(root, screenshot)))).toEqual([])
  })
  it('detects paths, tokens and addresses without storing actual samples', () => {
    for (const value of [
      '/' + 'Users/' + 'example',
      '/' + 'home/' + 'test',
      'C:' + '\\Users\\' + 'example',
      'ghp_' + 'a'.repeat(32),
      'sk-' + 'a'.repeat(30),
      'AIza' + 'B'.repeat(36),
      '-----BEGIN ' + 'PRIVATE KEY-----',
      'person' + '@' + 'example.net',
      'host.' + 'internal',
      'http://' + '192.168.1.1',
      '"synthetic":' + 'false',
    ]) {
      expect(scanText(value).length).toBeGreaterThan(0)
    }
    expect(scanText('demo@example.invalid')).toEqual([])
  })
  it('rejects unapproved artifacts, configuration and binary data', () => {
    for (const file of [
      '.env',
      '.env.' + 'local',
      'demo/other.json',
      'demo/nested/data.csv',
      'private.key',
      'example.db',
      'credentials.json',
      '.DS_Store',
      'dist/test.js',
    ]) {
      expect(forbidden(file)).toBe(true)
    }
    expect(scan('.env.example', Buffer.from('DEMO=enabled'))).toHaveLength(1)
    expect(scan('docs/test.md', Buffer.of(0))).toHaveLength(1)
    expect(scan(screenshot, Buffer.from('unreviewed'))).toHaveLength(1)
  })
})
