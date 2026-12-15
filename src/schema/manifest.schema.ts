import { z } from 'zod'
import { TimeSchema } from './graph.schema.js'

export const GRAPH_PATH = 'demo/synthetic-graph.v1.json'
export const SHA256_REGEX = /^[a-f0-9]{64}$/
export const ManifestArtifactSchema = z.strictObject({
  path: z.literal(GRAPH_PATH),
  datasetId: z.literal('helios-urban-grid-synthetic-v1'),
  graphSchemaVersion: z.literal('1.0.0'),
  hashAlgorithm: z.literal('sha256'),
  hashMode: z.enum(['raw-file-bytes', 'canonical-json']),
  sha256: z.string().regex(SHA256_REGEX),
  counts: z.strictObject({
    scopes: z.int().positive(),
    nodes: z.int().nonnegative(),
    edges: z.int().nonnegative(),
  }),
})
const count = z.int().nonnegative()
const expected = z.strictObject({
  allowedNodes: count,
  blockedNodes: count,
  allowedEdges: count,
  blockedEdges: count,
})
export const ExpectedGateExpectationsSchema = z.strictObject({ localAgent: expected, cloudAgent: expected })
export const DemoManifestSchema = z
  .strictObject({
    manifestVersion: z.literal('1.0.0'),
    generatedAt: TimeSchema,
    syntheticOnly: z.literal(true),
    license: z.literal('Apache-2.0'),
    artifact: ManifestArtifactSchema,
    expectedGateOutcomes: ExpectedGateExpectationsSchema,
  })
  .superRefine(({ artifact, expectedGateOutcomes }, ctx) => {
    for (const [agent, outcome] of Object.entries(expectedGateOutcomes)) {
      if (
        outcome.allowedNodes + outcome.blockedNodes !== artifact.counts.nodes ||
        outcome.allowedEdges + outcome.blockedEdges !== artifact.counts.edges
      ) {
        ctx.addIssue({ code: 'custom', path: ['expectedGateOutcomes', agent], message: 'Totals disagree' })
      }
    }
  })
export type DemoManifest = z.infer<typeof DemoManifestSchema>
export const parseDemoManifest = (input: unknown): DemoManifest => DemoManifestSchema.parse(input)
