import { z } from 'zod'
import { ScopeDefinitionSchema, ScopeIdSchema } from './scope.schema.js'
export { ScopeDefinitionSchema, type ScopeDefinition } from './scope.schema.js'

export const NODE_TYPES = ['concept', 'system', 'decision', 'incident'] as const
export const RELATION_TYPES = [
  'depends_on',
  'governs',
  'affects',
  'mitigates',
  'blocks_cloud_export',
  'verified_by',
  'supersedes',
  'published_as',
] as const
export const NodeTypeSchema = z.enum(NODE_TYPES)
export const RelationTypeSchema = z.enum(RELATION_TYPES)
export const TimeSchema = z.iso
  .datetime({ offset: true })
  .max(40)
  .refine((value) => Number.isFinite(Date.parse(value)), 'Invalid instant')
const id = z.string().regex(/^[a-z0-9][a-z0-9._-]{0,119}$/)
const text = (limit: number) => z.string().min(1).max(limit).regex(/\S/)
export const SourceRefSchema = z
  .string()
  .max(300)
  .regex(/^synthetic:\/\/[a-z0-9-]+(?:\/[a-zA-Z0-9][a-zA-Z0-9._-]*)+$/)
export const GraphNodeSchema = z.strictObject({
  id,
  type: NodeTypeSchema,
  label: text(160),
  scope: ScopeIdSchema,
  cluster: id.max(80),
  timestamp: TimeSchema,
  confidence: z.number().min(0).max(1),
  sourceRef: z.union([SourceRefSchema, z.literal('redacted://policy')]),
  summary: text(600),
})
export const GraphEdgeSchema = z.strictObject({
  id,
  source: id,
  target: id,
  relation: RelationTypeSchema,
  verified: z.boolean(),
  timestamp: TimeSchema,
})
export type NodeType = z.infer<typeof NodeTypeSchema>
export type RelationType = z.infer<typeof RelationTypeSchema>
export type GraphNode = z.infer<typeof GraphNodeSchema>
export type GraphEdge = z.infer<typeof GraphEdgeSchema>

export const GraphViewSchema = z
  .strictObject({
    schemaVersion: z.literal('1.0.0'),
    datasetId: id,
    synthetic: z.literal(true),
    generatedAt: TimeSchema,
    description: text(500),
    scopes: z.array(ScopeDefinitionSchema).max(32),
    nodes: z.array(GraphNodeSchema).max(256),
    edges: z.array(GraphEdgeSchema).max(2048),
  })
  .superRefine((g, ctx) => {
    const fail = (path: (string | number)[], message: string) =>
      ctx.addIssue({ code: 'custom', path, message })
    for (const kind of ['scopes', 'nodes', 'edges'] as const) {
      const seen = new Set<string>()
      g[kind].forEach((item, i) => {
        if (seen.has(item.id)) fail([kind, i, 'id'], 'Duplicate ID')
        seen.add(item.id)
      })
    }
    const scopes = new Set(g.scopes.map((s) => s.id))
    const nodes = new Map(g.nodes.map((n) => [n.id, Date.parse(n.timestamp)]))
    const end = Date.parse(g.generatedAt)
    g.nodes.forEach((n, i) => {
      if (!scopes.has(n.scope)) fail(['nodes', i, 'scope'], 'Unknown scope')
      if (Date.parse(n.timestamp) > end) fail(['nodes', i, 'timestamp'], 'Node after snapshot')
    })
    g.edges.forEach((e, i) => {
      const t = Date.parse(e.timestamp)
      if (e.source === e.target) fail(['edges', i, 'target'], 'Self-loop')
      if (t > end) fail(['edges', i, 'timestamp'], 'Edge after snapshot')
      for (const key of ['source', 'target'] as const) {
        const observed = nodes.get(e[key])
        if (observed === undefined) fail(['edges', i, key], 'Missing endpoint')
        else if (t < observed) fail(['edges', i, 'timestamp'], 'Edge precedes endpoint')
      }
    })
  })

// Only a projection may be empty or contain redacted references.
export const KnowledgeGraphSchema = GraphViewSchema.superRefine((graph, ctx) => {
  if (!graph.scopes.length) ctx.addIssue({ code: 'custom', path: ['scopes'], message: 'Missing scopes' })
  graph.nodes.forEach((node, i) => {
    if (!SourceRefSchema.safeParse(node.sourceRef).success)
      ctx.addIssue({
        code: 'custom',
        path: ['nodes', i, 'sourceRef'],
        message: 'Expected synthetic reference',
      })
  })
})
export type KnowledgeGraph = z.infer<typeof KnowledgeGraphSchema>
export type GraphView = z.infer<typeof GraphViewSchema>
export const parseKnowledgeGraph = (input: unknown): KnowledgeGraph => KnowledgeGraphSchema.parse(input)
