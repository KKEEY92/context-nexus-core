import { readFileSync } from 'node:fs'
import { parseKnowledgeGraph } from '../src/schema/graph.schema.js'
import { parseDemoManifest } from '../src/schema/manifest.schema.js'
import { decodeJson } from '../src/engine/integrity.js'

export const bytes = readFileSync(new URL('../demo/synthetic-graph.v1.json', import.meta.url))
export const demo = parseKnowledgeGraph(decodeJson(bytes))
export const meta = parseDemoManifest(
  decodeJson(readFileSync(new URL('../demo/synthetic-manifest.json', import.meta.url))),
)
